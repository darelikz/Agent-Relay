import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { claudeCodeAdapter } from '@agent-relay/adapter-claude-code';
import { codebuddyAdapter } from '@agent-relay/adapter-codebuddy';
import { codexAdapter } from '@agent-relay/adapter-codex';
import { opencodeAdapter } from '@agent-relay/adapter-opencode';
import type { AgentProfile, AgentRelayState, RuntimeHandle, RuntimeName, User } from '@agent-relay/core';
import { randomUUID } from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import {
  acceptHandoff,
  addWorkspaceMember,
  finishRun,
  recoverInterruptedRuns,
  createWorkspace,
  createWorkspaceInvite,
  createAgent,
  createCapability,
  createProject,
  createTopic,
  createMcpToolCallRequest,
  completeMcpToolCall,
  handoff,
  markMcpToolCallRunning,
  initialState,
  removeWorkspaceMember,
  reviewMcpToolCall,
  consumeWorkspaceInvite,
  getWorkspaceInvite,
  saveMemory,
  reviewMemory,
  startRun,
  updateWorkspaceMemberRole,
  updateCapabilityMcpTools,
} from './state';
import {
  clearSessionCookie,
  createSessionRecord,
  createSessionToken,
  getSessionUser,
  hashSessionToken,
  hashPassword,
  parseCookies,
  sanitizeUser,
  serializeSessionCookie,
  verifyPassword,
} from './auth';
import {
  canOperate,
  getPrimaryWorkspaceMembership,
  getWorkspaceMembership,
  getWorkspaceContext,
  isAgentInWorkspace,
  isProjectInWorkspace,
  isTopicInWorkspace,
  isTopicOperator,
  isWorkspaceMember,
  isOperableMember,
  sanitizeWorkspaceState,
} from './authorization';
import { loadState, getStateFile, saveState as persistState } from './stateStorage';
import { lockStateFile } from './stateLock';
import { serveWeb } from './staticWeb';
import { publishStateUpdate, subscribeStateUpdates } from './eventBus';
import { prepareRuntimeExecution } from './capabilityRuntime';
import { callMcpTool, discoverMcpTools, isMcpCommandAllowed } from './mcpClient';
import { StateStore } from './stateCommit';
import { runtimeDirectory, runtimeStatuses } from './runtimeStatus';
import { AttemptLimiter } from './rateLimit';
import { ConversationService } from './conversationService';
import { conversationRoute } from './conversationRoutes';
import { recoverConversations } from './conversation';

const store = new StateStore<AgentRelayState>(structuredClone(initialState), persistState,
  (next, previous) => {
    const workspaceIds = new Set([...next.workspaces, ...previous.workspaces].map((workspace) => workspace.id));
    for (const workspaceId of workspaceIds) {
      const scope = (value: AgentRelayState) => {
        const membership = value.workspaceMembers.find((member) => member.workspaceId === workspaceId);
        // Compare all management-visible changes; SSE carries only a notification, never this state.
        return membership ? sanitizeWorkspaceState(value, { ...membership, role: 'owner' }) : null;
      };
      const sessions = (value: AgentRelayState) => {
        const members = new Set(value.workspaceMembers.filter((member) => member.workspaceId === workspaceId).map((member) => member.userId));
        return value.sessions.filter((session) => members.has(session.userId));
      };
      if (JSON.stringify(scope(next)) !== JSON.stringify(scope(previous)) ||
          JSON.stringify(sessions(next)) !== JSON.stringify(sessions(previous))) publishStateUpdate(workspaceId);
    }
  });

const runtimeAdapters = {
  'claude-code': claudeCodeAdapter,
  codebuddy: codebuddyAdapter,
  codex: codexAdapter,
  opencode: opencodeAdapter,
} as const;
const runtimeHandles = new Map<string, Promise<RuntimeHandle>>();
const auditContext = new AsyncLocalStorage<{ actor: string; action: string; body: Record<string, unknown>; recorded: boolean }>();
let shuttingDown = false;
let unlockState: (() => Promise<void>) | undefined;

const updateRun = (runId: string, operation: (draft: AgentRelayState) => void) =>
  store.run(async (draft) => {
    if (!draft.runs.some((run) => run.id === runId)) return;
    operation(draft);
    await saveState(draft);
  });

const workspaceRoles = ['owner', 'admin', 'member', 'viewer'] as const;
type WorkspaceRole = (typeof workspaceRoles)[number];

const saveState = async (nextState: AgentRelayState): Promise<void> => {
  const context = auditContext.getStore();
  const auditable = context && /^\/api\/(workspace|agent|handoff|memory\/review|run\/stop|conversation\/(stop|cancel|resume)|capability\/mcp\/tool-call)/.test(context.action);
  if (auditable && !context.recorded && JSON.stringify(nextState) !== JSON.stringify(store.snapshot())) {
    const workspaceId = typeof context.body.workspaceId === 'string' ? context.body.workspaceId
      : context.action === '/api/workspace' ? nextState.workspaces.at(-1)?.id : undefined;
    const targetId = ['inviteId', 'agentId', 'handoffId', 'memoryId', 'runId', 'requestId', 'userId']
      .map((key) => context.body[key]).find((value) => typeof value === 'string')
      ?? (context.action === '/api/agent' ? nextState.agents.at(-1)?.id
        : context.action === '/api/workspace/invite' ? nextState.workspaceInvites.at(-1)?.id
        : context.action === '/api/handoff' ? nextState.handoffs.at(-1)?.id : workspaceId);
    const executing = context.action.endsWith('/execute');
    const call = executing ? nextState.mcpToolCalls.find((item) => item.id === targetId) : undefined;
    if (workspaceId && targetId && (!executing || call?.status === 'succeeded')) {
      (nextState.auditLogs ??= []).push({ id: randomUUID(), workspaceId, actorUserId: context.actor,
        action: context.action, targetId: String(targetId), createdAt: new Date().toISOString(), outcome: 'succeeded' });
      context.recorded = true;
    }
  }
  await store.commit(nextState);
};

type JsonBody = Record<string, unknown>;

const sendJson = (response: ServerResponse, statusCode: number, body: unknown) => {
  response.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(body));
};

const loginAttempts = new AttemptLimiter();
const MAX_BODY_BYTES = 1024 * 1024;
const SECURE_COOKIES = process.env.AGENT_RELAY_SECURE_COOKIES === '1';
const ALLOWED_ORIGINS = new Set(
  (process.env.AGENT_RELAY_ALLOWED_ORIGINS ?? 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
);

const isLoginRateLimited = (request: IncomingMessage): boolean => {
  return loginAttempts.limited(request.socket.remoteAddress ?? 'unknown');
};

const recordFailedLogin = (request: IncomingMessage) => {
  loginAttempts.record(request.socket.remoteAddress ?? 'unknown');
};

const clearLoginAttempts = (request: IncomingMessage) => {
  loginAttempts.clear(request.socket.remoteAddress ?? 'unknown');
};

const readBody = async (request: IncomingMessage): Promise<JsonBody> => {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const nextChunk = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += nextChunk.byteLength;
    if (size > MAX_BODY_BYTES) throw new Error('body_too_large');
    chunks.push(nextChunk);
  }
  if (chunks.length === 0) return {};
  const body: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('invalid_body');
  return body as JsonBody;
};

const readString = (body: JsonBody, key: string, maxLength: number): string => {
  const value = typeof body[key] === 'string' ? body[key].trim() : '';
  return value.length <= maxLength ? value : '';
};

const readStringArray = (body: JsonBody, key: string, maxLength: number): string[] => {
  const value = body[key];
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => String(item).trim())
    .filter((item) => item.length > 0 && item.length <= maxLength)
    .slice(0, 50);
};

const isCapabilityInWorkspace = (
  state: AgentRelayState,
  workspaceId: string,
  capabilityId: string,
  kind: 'plugin' | 'skill' | 'mcp',
): boolean =>
  state.capabilities.some(
    (capability) =>
      capability.id === capabilityId &&
      capability.workspaceId === workspaceId &&
      capability.kind === kind,
  );

const readMcpToolArguments = (body: JsonBody): Record<string, unknown> | undefined => {
  const value = body.arguments;
  if (value === undefined) return {};
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  return value as Record<string, unknown>;
};

const formatMcpToolResult = (result: unknown): string => {
  const text = JSON.stringify(result ?? null);
  return text.length > 20_000 ? `${text.slice(0, 20_000)}…` : text;
};

const isAdminRole = (role: WorkspaceRole): boolean => role === 'owner' || role === 'admin';

const readCapabilityConfig = (
  body: JsonBody,
  kind: string,
): { instructions?: string; mcp?: {
  transport: 'stdio';
  command: string;
  args: string[];
  enabledTools: string[];
  discoveredTools: [];
} } => {
  if (kind === 'skill') {
    const instructions = readString(body, 'instructions', 4000);
    return instructions ? { instructions } : {};
  }
  if (kind !== 'mcp') return {};

  const command = readString(body, 'command', 300);
  const args = readStringArray(body, 'args', 500);
  if (!command || !isMcpCommandAllowed(command)) return {};
  return {
    mcp: {
      transport: 'stdio',
      command,
      args,
      enabledTools: [],
      discoveredTools: [],
    },
  };
};

const readWorkspaceRole = (body: JsonBody): WorkspaceRole | undefined => {
  const role = readString(body, 'role', 20);
  return workspaceRoles.includes(role as WorkspaceRole) ? (role as WorkspaceRole) : undefined;
};

const conversations = new ConversationService(store, saveState, runtimeAdapters);

const dispatchInternal = async (
  request: IncomingMessage,
  method: string | undefined,
  pathname: string,
  body: JsonBody,
  currentUser: User | null,
  response: ServerResponse,
  state: AgentRelayState,
) => {
  if (method === 'POST' && ['/api/conversation/send', '/api/conversation/cancel', '/api/conversation/stop', '/api/conversation/resume'].includes(pathname)) {
    const result = await conversationRoute(pathname, body, currentUser, state, saveState, conversations);
    sendJson(response, result.status, result.body);
    return;
  }
  if (method === 'GET' && pathname === '/health') {
    sendJson(response, 200, { status: 'ok', version: '0.1.0', node: process.version });
    return;
  }

  if (method === 'GET' && pathname === '/api/instance') {
    sendJson(response, 200, { demo: false });
    return;
  }

  if (method === 'POST' && pathname === '/api/auth/register') {
    if (isLoginRateLimited(request)) {
      sendJson(response, 429, { error: 'too_many_attempts' });
      return;
    }
    recordFailedLogin(request);
    const name = readString(body, 'name', 80);
    const email = readString(body, 'email', 254).toLowerCase();
    const password = String(body.password ?? '');
    const invitationToken = readString(body, 'invitationToken', 100);
    const invitation = invitationToken
      ? getWorkspaceInvite(state, hashSessionToken(invitationToken))
      : undefined;

    if (!name || !email.includes('@') || password.length < 8 || password.length > 128) {
      sendJson(response, 422, { error: 'invalid_registration' });
      return;
    }

    if (invitationToken && !invitation) {
      sendJson(response, 403, { error: 'invalid_invitation' });
      return;
    }

    if (state.users.some((user) => user.email === email)) {
      sendJson(response, 409, { error: 'email_already_registered' });
      return;
    }

    const passwordHash = await hashPassword(password);
    const user: User = {
      id: `user_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
      name,
      email,
      passwordHash,
    };
    state.users.push(user);

    const workspace = invitation
      ? state.workspaces.find((item) => item.id === invitation.workspaceId)
      : undefined;
    const role = invitation?.role ?? 'member';

    if (workspace && invitation) {
      const consumedInvite = consumeWorkspaceInvite(state, {
        tokenHash: hashSessionToken(invitationToken),
        userId: user.id,
      });
      if (!consumedInvite) {
        state.users.pop();
        sendJson(response, 409, { error: 'invitation_already_used' });
        return;
      }
      state.workspaceMembers.push({
        id: `member_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
        workspaceId: workspace.id,
        userId: user.id,
        role,
      });
    }

    const token = createSessionToken();
    state.sessions.push(createSessionRecord(user.id, token));
    await saveState(state);

    response.setHeader('Set-Cookie', serializeSessionCookie(token, SECURE_COOKIES));
    sendJson(response, 201, { user: sanitizeUser(user) });
    return;
  }

  if (method === 'POST' && pathname === '/api/auth/login') {
    if (isLoginRateLimited(request)) {
      sendJson(response, 429, { error: 'too_many_attempts' });
      return;
    }
    const email = String(body.email ?? '').trim().toLowerCase();
    const password = String(body.password ?? '');
    const user = state.users.find((item) => item.email === email);
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      recordFailedLogin(request);
      sendJson(response, 401, { error: 'invalid_credentials' });
      return;
    }

    clearLoginAttempts(request);

    const token = createSessionToken();
    state.sessions.push(createSessionRecord(user.id, token));
    await saveState(state);

    response.setHeader('Set-Cookie', serializeSessionCookie(token, SECURE_COOKIES));
    sendJson(response, 200, { user: sanitizeUser(user) });
    return;
  }

  if (method === 'POST' && pathname === '/api/auth/logout') {
    if (currentUser) {
      const token = parseCookies(request.headers.cookie)['agent_relay_session'];
      if (token) {
        const tokenHash = hashSessionToken(token);
        state.sessions = state.sessions.filter((session) => session.tokenHash !== tokenHash);
      }
      await saveState(state);
    }
    response.setHeader('Set-Cookie', clearSessionCookie());
    sendJson(response, 200, { status: 'ok' });
    return;
  }

  if (method === 'GET' && pathname === '/api/auth/me') {
    if (!currentUser) {
      sendJson(response, 401, { error: 'unauthenticated' });
      return;
    }
    const membership = getPrimaryWorkspaceMembership(state, currentUser.id);
    const memberships = state.workspaceMembers.filter((member) => member.userId === currentUser.id);
    const workspaces = memberships
      .map((member) => {
        const workspace = state.workspaces.find((item) => item.id === member.workspaceId);
        return workspace
          ? {
              id: workspace.id,
              name: workspace.name,
              role: member.role,
            }
          : null;
      })
      .filter((workspace) => workspace !== null);
    sendJson(response, 200, {
      user: sanitizeUser(currentUser),
      workspace: membership
        ? {
            id: membership.workspaceId,
            role: membership.role,
          }
        : null,
      workspaces,
    });
    return;
  }

  if (method === 'GET' && pathname === '/api/workspaces') {
    if (!currentUser) {
      sendJson(response, 401, { error: 'unauthenticated' });
      return;
    }
    const memberships = state.workspaceMembers.filter((member) => member.userId === currentUser.id);
    const workspaces = memberships
      .map((member) => {
        const workspace = state.workspaces.find((item) => item.id === member.workspaceId);
        return workspace ? { ...workspace, role: member.role } : null;
      })
      .filter((workspace): workspace is NonNullable<typeof workspace> => workspace !== null);
    sendJson(response, 200, { workspaces });
    return;
  }

  if (method === 'POST' && pathname === '/api/workspace') {
    if (!currentUser) {
      sendJson(response, 401, { error: 'unauthenticated' });
      return;
    }
    const name = readString(body, 'name', 120);
    if (!name) {
      sendJson(response, 422, { error: 'invalid_workspace' });
      return;
    }
    const workspace = createWorkspace(state, { name, ownerUserId: currentUser.id });
    await saveState(state);
    sendJson(response, 201, workspace);
    return;
  }

  if (method === 'POST' && pathname === '/api/workspace/member') {
    if (!currentUser) {
      sendJson(response, 401, { error: 'unauthenticated' });
      return;
    }
    const workspaceId = readString(body, 'workspaceId', 100);
    const actorMembership = getWorkspaceMembership(state, currentUser.id, workspaceId);
    if (!actorMembership || (actorMembership.role !== 'owner' && actorMembership.role !== 'admin')) {
      sendJson(response, 403, { error: 'forbidden' });
      return;
    }
    const email = readString(body, 'email', 254).toLowerCase();
    const role = readWorkspaceRole(body);
    if (!email.includes('@') || !role) {
      sendJson(response, 422, { error: 'invalid_member' });
      return;
    }
    if (role === 'owner' && actorMembership.role !== 'owner') {
      sendJson(response, 403, { error: 'owner_role_requires_owner' });
      return;
    }
    const membership = addWorkspaceMember(state, {
      workspaceId,
      email,
      role,
    });
    if (!membership) {
      sendJson(response, 404, { error: 'user_not_found' });
      return;
    }
    await saveState(state);
    sendJson(response, 201, membership);
    return;
  }

  if (method === 'POST' && pathname === '/api/workspace/invite') {
    if (!currentUser) {
      sendJson(response, 401, { error: 'unauthenticated' });
      return;
    }
    const workspaceId = readString(body, 'workspaceId', 100);
    const actorMembership = getWorkspaceMembership(state, currentUser.id, workspaceId);
    const role = readWorkspaceRole(body);
    if (!actorMembership || (actorMembership.role !== 'owner' && actorMembership.role !== 'admin')) {
      sendJson(response, 403, { error: 'forbidden' });
      return;
    }
    if (!role) {
      sendJson(response, 422, { error: 'invalid_role' });
      return;
    }
    if (role === 'owner' && actorMembership.role !== 'owner') {
      sendJson(response, 403, { error: 'owner_role_requires_owner' });
      return;
    }

    const invitationToken = createSessionToken();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const invite = createWorkspaceInvite(state, {
      workspaceId,
      role,
      createdBy: currentUser.id,
      tokenHash: hashSessionToken(invitationToken),
      expiresAt,
    });
    if (!invite) {
      sendJson(response, 404, { error: 'workspace_not_found' });
      return;
    }
    await saveState(state);
    sendJson(response, 201, { token: invitationToken, invite });
    return;
  }

  if (method === 'POST' && pathname === '/api/workspace/member/role') {
    if (!currentUser) {
      sendJson(response, 401, { error: 'unauthenticated' });
      return;
    }
    const workspaceId = readString(body, 'workspaceId', 100);
    const userId = readString(body, 'userId', 100);
    const nextRole = readWorkspaceRole(body);
    const actorMembership = getWorkspaceMembership(state, currentUser.id, workspaceId);
    const targetMembership = state.workspaceMembers.find(
      (member) => member.workspaceId === workspaceId && member.userId === userId,
    );
    if (
      !actorMembership ||
      !targetMembership ||
      (actorMembership.role !== 'owner' && actorMembership.role !== 'admin')
    ) {
      sendJson(response, 403, { error: 'forbidden' });
      return;
    }
    if (
      !nextRole ||
      (nextRole === 'owner' && actorMembership.role !== 'owner') ||
      (targetMembership.role === 'owner' && actorMembership.role !== 'owner')
    ) {
      sendJson(response, 403, { error: 'owner_role_requires_owner' });
      return;
    }
    const ownerCount = state.workspaceMembers.filter(
      (member) => member.workspaceId === workspaceId && member.role === 'owner',
    ).length;
    if (targetMembership.role === 'owner' && nextRole !== 'owner' && ownerCount <= 1) {
      sendJson(response, 409, { error: 'last_owner_required' });
      return;
    }

    const membership = updateWorkspaceMemberRole(state, { workspaceId, userId, role: nextRole });
    if (!membership) {
      sendJson(response, 404, { error: 'member_not_found' });
      return;
    }
    await saveState(state);
    sendJson(response, 200, membership);
    return;
  }

  if (method === 'POST' && pathname === '/api/workspace/member/remove') {
    if (!currentUser) {
      sendJson(response, 401, { error: 'unauthenticated' });
      return;
    }
    const workspaceId = readString(body, 'workspaceId', 100);
    const userId = readString(body, 'userId', 100);
    const actorMembership = getWorkspaceMembership(state, currentUser.id, workspaceId);
    const targetMembership = state.workspaceMembers.find(
      (member) => member.workspaceId === workspaceId && member.userId === userId,
    );
    if (
      !actorMembership ||
      !targetMembership ||
      (actorMembership.role !== 'owner' && actorMembership.role !== 'admin')
    ) {
      sendJson(response, 403, { error: 'forbidden' });
      return;
    }
    if (targetMembership.role === 'owner' && actorMembership.role !== 'owner') {
      sendJson(response, 403, { error: 'owner_role_requires_owner' });
      return;
    }
    const ownerCount = state.workspaceMembers.filter(
      (member) => member.workspaceId === workspaceId && member.role === 'owner',
    ).length;
    if (targetMembership.role === 'owner' && ownerCount <= 1) {
      sendJson(response, 409, { error: 'last_owner_required' });
      return;
    }

    const membership = removeWorkspaceMember(state, { workspaceId, userId });
    if (!membership) {
      sendJson(response, 404, { error: 'member_not_found' });
      return;
    }
    await saveState(state);
    sendJson(response, 200, membership);
    return;
  }

  if (method === 'GET' && pathname === '/api/events') {
    if (!currentUser) {
      sendJson(response, 401, { error: 'unauthenticated' });
      return;
    }
    const workspaceId = new URL(request.url ?? '', 'http://localhost').searchParams.get('workspaceId') ?? undefined;
    const membership = getWorkspaceMembership(state, currentUser.id, workspaceId);
    if (!membership) {
      sendJson(response, 403, { error: 'no_workspace' });
      return;
    }

    response.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    response.write('retry: 3000\n\n');
    response.write('event: connected\ndata: ok\n\n');

    const unsubscribe = subscribeStateUpdates(() => {
      const latest = store.snapshot();
      if (!getWorkspaceMembership(latest, currentUser.id, membership.workspaceId) ||
          (request.headers.cookie && !getSessionUser(latest, parseCookies(request.headers.cookie)['agent_relay_session']))) {
        response.end();
        return;
      }
      response.write('event: state-updated\ndata: ok\n\n');
    }, membership.workspaceId);
    const heartbeat = setInterval(() => {
      response.write(': ping\n\n');
    }, 15000);
    const cleanup = () => {
      clearInterval(heartbeat);
      unsubscribe();
    };

    response.once('close', cleanup);
    request.once('close', cleanup);
    return;
  }

  if (method === 'GET' && pathname === '/api/state') {
    if (!currentUser) {
      sendJson(response, 401, { error: 'unauthenticated' });
      return;
    }
    const workspaceId = new URL(request.url ?? '', 'http://localhost').searchParams.get('workspaceId') ?? undefined;
    const membership = getWorkspaceMembership(state, currentUser.id, workspaceId);
    if (!membership) {
      sendJson(response, 403, { error: 'no_workspace' });
      return;
    }
    sendJson(response, 200, sanitizeWorkspaceState(state, membership));
    return;
  }

  if (method === 'POST' && pathname === '/api/topic') {
    if (!currentUser) {
      sendJson(response, 401, { error: 'unauthenticated' });
      return;
    }
    const workspaceId = readString(body, 'workspaceId', 100);
    const membership = getWorkspaceMembership(state, currentUser.id, workspaceId);
    if (!membership || !canOperate(membership.role)) {
      sendJson(response, 403, { error: 'forbidden' });
      return;
    }
    const context = getWorkspaceContext(state, membership);
    const projectId = readString(body, 'projectId', 100);
    const agentProfileId = readString(body, 'agentProfileId', 100);
    const title = readString(body, 'title', 160);

    if (
      !isProjectInWorkspace(projectId, context) ||
      !isAgentInWorkspace(state, agentProfileId, context) ||
      !title
    ) {
      sendJson(response, 422, { error: 'invalid_topic' });
      return;
    }

    const observerUserIds = Array.isArray(body.observerUserIds)
      ? body.observerUserIds.map(String)
      : undefined;
    if (observerUserIds?.some((userId) => !isWorkspaceMember(userId, context))) {
      sendJson(response, 422, { error: 'invalid_observers' });
      return;
    }

    const topic = createTopic(state, {
      projectId,
      title,
      agentProfileId,
      operatorUserId: currentUser.id,
      observerUserIds,
    });
    await saveState(state);
    sendJson(response, 201, topic);
    return;
  }

  if (method === 'POST' && pathname === '/api/project') {
    if (!currentUser) {
      sendJson(response, 401, { error: 'unauthenticated' });
      return;
    }
    const workspaceId = readString(body, 'workspaceId', 100);
    const membership = getWorkspaceMembership(state, currentUser.id, workspaceId);
    if (!membership || !canOperate(membership.role)) {
      sendJson(response, 403, { error: 'forbidden' });
      return;
    }

    const name = readString(body, 'name', 120);
    if (!name) {
      sendJson(response, 422, { error: 'invalid_project' });
      return;
    }

    const project = createProject(state, {
      workspaceId: membership.workspaceId,
      name,
    });
    if (!project) {
      sendJson(response, 404, { error: 'workspace_not_found' });
      return;
    }

    await saveState(state);
    sendJson(response, 201, project);
    return;
  }

  if (method === 'POST' && pathname === '/api/capability') {
    if (body.kind === 'plugin') { sendJson(response, 422, { error: 'plugin_not_supported' }); return; }
    if (!currentUser) {
      sendJson(response, 401, { error: 'unauthenticated' });
      return;
    }
    const workspaceId = readString(body, 'workspaceId', 100);
    const membership = getWorkspaceMembership(state, currentUser.id, workspaceId);
    if (!membership || !isAdminRole(membership.role)) {
      sendJson(response, 403, { error: 'forbidden' });
      return;
    }
    const kind = readString(body, 'kind', 20);
    const name = readString(body, 'name', 120);
    const description = readString(body, 'description', 400);
    const config = readCapabilityConfig(body, kind);
    if (
      (kind !== 'plugin' && kind !== 'skill' && kind !== 'mcp') ||
      !name ||
      !description ||
      (kind === 'mcp' && !config.mcp)
    ) {
      sendJson(response, 422, { error: 'invalid_capability' });
      return;
    }

    const capability = createCapability(state, {
      workspaceId: membership.workspaceId,
      kind,
      name,
      description,
      config,
    });
    if (!capability) {
      sendJson(response, 404, { error: 'workspace_not_found' });
      return;
    }
    await saveState(state);
    sendJson(response, 201, capability);
    return;
  }

  if (method === 'POST' && pathname === '/api/capability/mcp/discover') {
    if (!currentUser) {
      sendJson(response, 401, { error: 'unauthenticated' });
      return;
    }
    const workspaceId = readString(body, 'workspaceId', 100);
    const membership = getWorkspaceMembership(state, currentUser.id, workspaceId);
    if (!membership || !isAdminRole(membership.role)) {
      sendJson(response, 403, { error: 'forbidden' });
      return;
    }

    const capabilityId = readString(body, 'capabilityId', 100);
    const capability = state.capabilities.find(
      (item) =>
        item.id === capabilityId &&
        item.workspaceId === membership.workspaceId &&
        item.kind === 'mcp',
    );
    if (!capability?.config?.mcp) {
      sendJson(response, 404, { error: 'mcp_capability_not_found' });
      return;
    }
    if (!isMcpCommandAllowed(capability.config.mcp.command)) {
      sendJson(response, 403, { error: 'mcp_command_not_allowed' });
      return;
    }

    let tools;
    try {
      tools = await discoverMcpTools(capability.config.mcp);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      sendJson(response, 502, { error: 'mcp_discovery_failed', message });
      return;
    }

    const updated = updateCapabilityMcpTools(state, {
      workspaceId: membership.workspaceId,
      capabilityId: capability.id,
      tools,
    });
    if (!updated) {
      sendJson(response, 404, { error: 'mcp_capability_not_found' });
      return;
    }
    await saveState(state);
    sendJson(response, 200, { capability: updated, tools });
    return;
  }

  if (method === 'POST' && pathname === '/api/capability/mcp/tool-call') {
    if (!currentUser) {
      sendJson(response, 401, { error: 'unauthenticated' });
      return;
    }
    const workspaceId = readString(body, 'workspaceId', 100);
    const membership = getWorkspaceMembership(state, currentUser.id, workspaceId);
    if (!membership || !canOperate(membership.role)) {
      sendJson(response, 403, { error: 'forbidden' });
      return;
    }
    const context = getWorkspaceContext(state, membership);
    const topicId = readString(body, 'topicId', 100);
    const topic = state.topics.find((item) => item.id === topicId);
    if (!isTopicInWorkspace(topic, context)) {
      sendJson(response, 404, { error: 'topic_not_found' });
      return;
    }
    if (!isTopicOperator(topic, currentUser.id) && !isAdminRole(membership.role)) {
      sendJson(response, 403, { error: 'not_topic_operator' });
      return;
    }

    const runId = readString(body, 'runId', 100);
    if (runId && !context.runIds.has(runId)) {
      sendJson(response, 404, { error: 'run_not_found' });
      return;
    }
    const capabilityId = readString(body, 'capabilityId', 100);
    const toolName = readString(body, 'toolName', 200);
    const arguments_ = readMcpToolArguments(body);
    const capability = state.capabilities.find(
      (item) =>
        item.id === capabilityId &&
        item.workspaceId === membership.workspaceId &&
        item.kind === 'mcp',
    );
    if (!capability?.config?.mcp || !toolName || !arguments_) {
      sendJson(response, 422, { error: 'invalid_mcp_tool_call' });
      return;
    }
    if (!capability.config.mcp.enabledTools.includes(toolName)) {
      sendJson(response, 403, { error: 'mcp_tool_not_enabled' });
      return;
    }

    const request = createMcpToolCallRequest(state, {
      workspaceId: membership.workspaceId,
      topicId: topic.id,
      ...(runId ? { runId } : {}),
      capabilityId: capability.id,
      toolName,
      arguments: arguments_,
      requestedBy: currentUser.id,
    });
    if (!request) {
      sendJson(response, 409, { error: 'mcp_tool_call_not_created' });
      return;
    }
    await saveState(state);
    sendJson(response, 201, request);
    return;
  }

  if (
    (method === 'POST' &&
      (pathname === '/api/capability/mcp/tool-call/approve' ||
        pathname === '/api/capability/mcp/tool-call/reject')) ||
    (method === 'POST' && pathname === '/api/capability/mcp/tool-call/execute')
  ) {
    if (!currentUser) {
      sendJson(response, 401, { error: 'unauthenticated' });
      return;
    }
    const workspaceId = readString(body, 'workspaceId', 100);
    const membership = getWorkspaceMembership(state, currentUser.id, workspaceId);
    if (!membership || !isAdminRole(membership.role)) {
      sendJson(response, 403, { error: 'forbidden' });
      return;
    }
    const requestId = readString(body, 'requestId', 100);
    const toolCall = state.mcpToolCalls.find(
      (item) => item.id === requestId && item.workspaceId === membership.workspaceId,
    );
    if (!toolCall) {
      sendJson(response, 404, { error: 'mcp_tool_call_not_found' });
      return;
    }

    if (pathname === '/api/capability/mcp/tool-call/approve') {
      const reviewed = reviewMcpToolCall(state, {
        workspaceId: membership.workspaceId,
        requestId: toolCall.id,
        reviewedBy: currentUser.id,
        approve: true,
      });
      if (!reviewed) {
        sendJson(response, 409, { error: 'mcp_tool_call_not_pending' });
        return;
      }
      await saveState(state);
      sendJson(response, 200, reviewed);
      return;
    }

    if (pathname === '/api/capability/mcp/tool-call/reject') {
      const reviewed = reviewMcpToolCall(state, {
        workspaceId: membership.workspaceId,
        requestId: toolCall.id,
        reviewedBy: currentUser.id,
        approve: false,
      });
      if (!reviewed) {
        sendJson(response, 409, { error: 'mcp_tool_call_not_pending' });
        return;
      }
      await saveState(state);
      sendJson(response, 200, reviewed);
      return;
    }

    const capability = state.capabilities.find(
      (item) => item.id === toolCall.capabilityId && item.kind === 'mcp',
    );
    const mcpConfig = capability?.config?.mcp;
    if (!mcpConfig) {
      sendJson(response, 404, { error: 'mcp_capability_not_found' });
      return;
    }
    if (!isMcpCommandAllowed(mcpConfig.command)) {
      sendJson(response, 403, { error: 'mcp_command_not_allowed' });
      return;
    }

    const running = markMcpToolCallRunning(state, {
      workspaceId: membership.workspaceId,
      requestId: toolCall.id,
    });
    if (!running) {
      sendJson(response, 409, { error: 'mcp_tool_call_not_approved' });
      return;
    }
    await saveState(state);

    try {
      const result = await callMcpTool(mcpConfig, toolCall.toolName, toolCall.arguments);
      const completed = completeMcpToolCall(state, {
        workspaceId: membership.workspaceId,
        requestId: toolCall.id,
        result: formatMcpToolResult(result),
      });
      await saveState(state);
      sendJson(response, 200, completed);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const completed = completeMcpToolCall(state, {
        workspaceId: membership.workspaceId,
        requestId: toolCall.id,
        error: message.slice(0, 2000),
      });
      await saveState(state);
      sendJson(response, 502, { error: 'mcp_tool_call_failed', message, request: completed });
    }
    return;
  }

  if (method === 'POST' && (pathname === '/api/agent' || pathname === '/api/agent/update')) {
    if (!currentUser) {
      sendJson(response, 401, { error: 'unauthenticated' });
      return;
    }
    const workspaceId = readString(body, 'workspaceId', 100);
    const membership = getWorkspaceMembership(state, currentUser.id, workspaceId);
    if (!membership || !canOperate(membership.role)) {
      sendJson(response, 403, { error: 'forbidden' });
      return;
    }

    const name = readString(body, 'name', 120);
    const description = readString(body, 'description', 400);
    const model = readString(body, 'model', 120);
    const prompt = readString(body, 'prompt', 4000);
    const memoryPolicy = readString(body, 'memoryPolicy', 20);
    const skills = readStringArray(body, 'skills', 100);
    const plugins = readStringArray(body, 'plugins', 100);
    const existingAgent = pathname === '/api/agent/update' ? state.agents.find((item) => item.id === body.agentId && item.workspaceId === membership.workspaceId) : undefined;
    if (plugins.some((id) => !existingAgent?.plugins.includes(id))) { sendJson(response, 422, { error: 'plugin_not_supported' }); return; }
    const mcp = readStringArray(body, 'mcp', 100);
    if (
      !name ||
      !model ||
      (memoryPolicy !== 'workspace' && memoryPolicy !== 'project' && memoryPolicy !== 'topic')
    ) {
      sendJson(response, 422, { error: 'invalid_agent' });
      return;
    }
    if (
      skills.some((id) => !isCapabilityInWorkspace(state, membership.workspaceId, id, 'skill')) ||
      plugins.some((id) => !isCapabilityInWorkspace(state, membership.workspaceId, id, 'plugin')) ||
      mcp.some((id) => !isCapabilityInWorkspace(state, membership.workspaceId, id, 'mcp'))
    ) {
      sendJson(response, 422, { error: 'invalid_capability_binding' });
      return;
    }

    const values = {
      workspaceId: membership.workspaceId,
      name,
      description,
      model,
      prompt,
      memoryPolicy: memoryPolicy as AgentProfile['memoryPolicy'],
      skills,
      plugins,
      mcp,
    };
    const updating = pathname === '/api/agent/update';
    const agent = updating
      ? state.agents.find((item) => item.id === readString(body, 'agentId', 100) && item.workspaceId === membership.workspaceId)
      : createAgent(state, values);
    if (!agent) {
      sendJson(response, 404, { error: updating ? 'agent_not_found' : 'workspace_not_found' });
      return;
    }

    if (updating) Object.assign(agent, values);
    await saveState(state);
    sendJson(response, updating ? 200 : 201, agent);
    return;
  }

  if (method === 'POST' && pathname === '/api/run/start') {
    if (!currentUser) {
      sendJson(response, 401, { error: 'unauthenticated' });
      return;
    }
    const workspaceId = readString(body, 'workspaceId', 100);
    const membership = getWorkspaceMembership(state, currentUser.id, workspaceId);
    if (!membership || !canOperate(membership.role)) {
      sendJson(response, 403, { error: 'forbidden' });
      return;
    }
    const context = getWorkspaceContext(state, membership);
    const topic = state.topics.find((item) => item.id === readString(body, 'topicId', 100));
    if (!isTopicInWorkspace(topic, context)) {
      sendJson(response, 404, { error: 'topic_not_found' });
      return;
    }
    if (!isTopicOperator(topic, currentUser.id)) {
      sendJson(response, 403, { error: 'not_topic_operator' });
      return;
    }

    if (shuttingDown || state.runs.some((run) => run.topicId === topic.id &&
        ['queued', 'running', 'waiting'].includes(run.status))) {
      sendJson(response, 409, { error: 'run_already_active' });
      return;
    }

    const runtime = readString(body, 'runtime', 40) as RuntimeName;
    const allowedRuntimes: RuntimeName[] = ['codex', 'opencode', 'claude-code', 'codebuddy'];
    if (!allowedRuntimes.includes(runtime)) {
      sendJson(response, 422, { error: 'invalid_runtime' });
      return;
    }

    let cwd: string;
    try { cwd = await runtimeDirectory(); } catch {
      sendJson(response, 422, { error: 'invalid_runtime_directory' });
      return;
    }
    const taskPrompt =
      readString(body, 'prompt', 20000) || topic.title || 'Continue the current task.';
    const runInput = {
      topicId: topic.id,
      runtime,
      startedBy: currentUser.id,
    };
    const run = startRun(state, runInput);
    run.agentSnapshot = structuredClone(state.agents.find((agent) => agent.id === topic.agentProfileId));
    const executionPlan = prepareRuntimeExecution(state, {
      topic,
      taskPrompt,
      runId: run.id,
    });
    if (!executionPlan) {
      state.runs.pop();
      sendJson(response, 409, { error: 'agent_not_found' });
      return;
    }
    if (executionPlan.activationEvent) {
      state.events.push(executionPlan.activationEvent);
    }
    if (executionPlan.memoryActivationEvent) {
      state.events.push(executionPlan.memoryActivationEvent);
    }
    await saveState(state);

    const adapter = runtimeAdapters[runInput.runtime];
    if (adapter) {
      const started = adapter.start({
          cwd,
          model: executionPlan.model,
          prompt: executionPlan.prompt,
        });
      runtimeHandles.set(run.id, started);
      void started.then(async (handle) => {
          for await (const event of handle.stream()) {
            if (event.type === 'completed') {
              await updateRun(run.id, (draft) => {
                finishRun(draft, run.id, event.exitCode === 0 ? 'succeeded' : 'failed',
                  `${runtime} run completed with exit code ${event.exitCode ?? 'unknown'}`);
              });
            } else if (event.type === 'log') {
              await updateRun(run.id, (draft) => {
                if (draft.runs.find((item) => item.id === run.id)?.finishedAt) return;
                draft.events.push({
                id: `event_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
                topicId: runInput.topicId,
                runId: run.id,
                type: 'agent_output',
                content: event.message,
                createdAt: event.at,
                });
              });
            }
          }
        })
        .catch((error) => updateRun(run.id, (draft) => {
          finishRun(draft, run.id, 'failed', `${runtime} adapter error: ${String(error)}`);
        }))
        .catch((error) => console.error('[agent-relay] Run persistence failed', run.id, String(error)))
        .finally(() => { runtimeHandles.delete(run.id); conversations.kick(run.topicId); });
    }

    sendJson(response, 201, run);
    return;
  }

  if (method === 'POST' && (pathname === '/api/run/complete' || pathname === '/api/run/stop')) {
    if (!currentUser) {
      sendJson(response, 401, { error: 'unauthenticated' });
      return;
    }
    const workspaceId = readString(body, 'workspaceId', 100);
    const membership = getWorkspaceMembership(state, currentUser.id, workspaceId);
    if (!membership || !canOperate(membership.role)) {
      sendJson(response, 403, { error: 'forbidden' });
      return;
    }
    const context = getWorkspaceContext(state, membership);
    const runId = readString(body, 'runId', 100);
    const run = state.runs.find((item) => item.id === runId);
    if (!run || !context.runIds.has(run.id)) {
      sendJson(response, 404, { error: 'run_not_found' });
      return;
    }
    const topic = state.topics.find((item) => item.id === run.topicId);
    const conversation = state.conversationRequests?.find((item) => item.runId === run.id);
    if (conversation) {
      if (pathname === '/api/run/complete') { sendJson(response, 409, { error: 'conversation_complete_unsupported' }); return; }
      const result = await conversationRoute('/api/conversation/stop', { workspaceId, topicId: run.topicId, requestId: conversation.id },
        currentUser, state, saveState, conversations);
      sendJson(response, result.status, result.body);
      return;
    }
    if (!isTopicOperator(topic, currentUser.id)) {
      sendJson(response, 403, { error: 'not_topic_operator' });
      return;
    }
    const stopping = pathname === '/api/run/stop';
    if (run.finishedAt) { sendJson(response, 200, run); return; }
    const handle = await runtimeHandles.get(run.id)?.catch(() => undefined);
    if (handle && !run.finishedAt) await handle.stop();
    finishRun(state, run.id, stopping ? 'stopped' : 'succeeded', stopping ? 'Run stopped by Operator' : 'Run completed by Operator');
    await saveState(state);
    sendJson(response, 200, run);
    return;
  }

  if (method === 'POST' && pathname === '/api/handoff') {
    if (!currentUser) {
      sendJson(response, 401, { error: 'unauthenticated' });
      return;
    }
    const workspaceId = readString(body, 'workspaceId', 100);
    const membership = getWorkspaceMembership(state, currentUser.id, workspaceId);
    if (!membership || !canOperate(membership.role)) {
      sendJson(response, 403, { error: 'forbidden' });
      return;
    }
    const context = getWorkspaceContext(state, membership);
    const topic = state.topics.find((item) => item.id === readString(body, 'topicId', 100));
    if (!isTopicInWorkspace(topic, context)) {
      sendJson(response, 404, { error: 'topic_not_found' });
      return;
    }
    if (!isTopicOperator(topic, currentUser.id)) {
      sendJson(response, 403, { error: 'not_topic_operator' });
      return;
    }
    const toUserId = readString(body, 'toUserId', 100);
    if (toUserId === currentUser.id || !isOperableMember(state, toUserId, context)) {
      sendJson(response, 422, { error: 'invalid_handoff_target' });
      return;
    }
    if (state.runs.some((run) => run.topicId === topic.id && ['queued', 'running', 'waiting'].includes(run.status)) ||
        state.handoffs.some((item) => item.topicId === topic.id && !item.acceptedAt && !item.cancelledAt &&
          item.fromUserId === topic.operatorUserId && isOperableMember(state, item.toUserId, context))) {
      sendJson(response, 409, { error: 'handoff_conflict' });
      return;
    }
    const record = handoff(state, {
      topicId: topic.id,
      fromUserId: currentUser.id,
      toUserId,
    });
    await saveState(state);
    sendJson(response, 201, record);
    return;
  }

  if (method === 'POST' && (pathname === '/api/handoff/accept' || pathname === '/api/handoff/cancel')) {
    if (!currentUser) {
      sendJson(response, 401, { error: 'unauthenticated' });
      return;
    }
    const workspaceId = readString(body, 'workspaceId', 100);
    const membership = getWorkspaceMembership(state, currentUser.id, workspaceId);
    if (!membership || !canOperate(membership.role)) {
      sendJson(response, 403, { error: 'forbidden' });
      return;
    }
    const context = getWorkspaceContext(state, membership);
    const handoffId = readString(body, 'handoffId', 100);
    const record = state.handoffs.find((item) => item.id === handoffId);
    if (!record || !context.handoffIds.has(record.id)) {
      sendJson(response, 404, { error: 'handoff_not_found' });
      return;
    }
    if (record.acceptedAt || record.cancelledAt) {
      sendJson(response, 409, { error: 'handoff_not_pending' });
      return;
    }
    if (pathname === '/api/handoff/cancel') {
      if (record.fromUserId !== currentUser.id) {
        sendJson(response, 403, { error: 'not_topic_operator' });
        return;
      }
      record.cancelledAt = new Date().toISOString();
      state.events.push({ id: `event_${randomUUID()}`, topicId: record.topicId,
        type: 'handoff_cancelled', content: 'Handoff cancelled', createdAt: record.cancelledAt });
      await saveState(state);
      sendJson(response, 200, record);
      return;
    }
    if (record.toUserId !== currentUser.id) {
      sendJson(response, 403, { error: 'not_handoff_target' });
      return;
    }
    if (!isOperableMember(state, record.toUserId, context) ||
        state.topics.find((item) => item.id === record.topicId)?.operatorUserId !== record.fromUserId ||
        state.runs.some((run) => run.topicId === record.topicId && ['queued', 'running', 'waiting'].includes(run.status))) {
      sendJson(response, 409, { error: 'handoff_conflict' });
      return;
    }
    const accepted = acceptHandoff(state, record.id);
    if (!accepted) {
      sendJson(response, 404, { error: 'handoff_not_found' });
      return;
    }
    await saveState(state);
    sendJson(response, 200, accepted);
    return;
  }

  if (method === 'POST' && pathname === '/api/memory') {
    if (!currentUser) {
      sendJson(response, 401, { error: 'unauthenticated' });
      return;
    }
    const workspaceId = readString(body, 'workspaceId', 100);
    const membership = getWorkspaceMembership(state, currentUser.id, workspaceId);
    if (!membership || !canOperate(membership.role)) {
      sendJson(response, 403, { error: 'forbidden' });
      return;
    }
    const context = getWorkspaceContext(state, membership);
    const topic = state.topics.find((item) => item.id === readString(body, 'topicId', 100));
    const title = readString(body, 'title', 160);
    const content = readString(body, 'content', 10000);
    const visibility = readString(body, 'visibility', 20);
    const tags = readStringArray(body, 'tags', 40);

    if (
      workspaceId !== membership.workspaceId ||
      !isTopicInWorkspace(topic, context) ||
      !title ||
      !content ||
      (visibility !== 'workspace' && visibility !== 'project')
    ) {
      sendJson(response, 422, { error: 'invalid_memory' });
      return;
    }

    const memory = saveMemory(state, {
      workspaceId,
      topicId: topic.id,
      title,
      content,
      createdBy: currentUser.id,
      tags,
      visibility,
    });
    await saveState(state);
    sendJson(response, 201, memory);
    return;
  }

  if (method === 'POST' && pathname === '/api/memory/review') {
    if (!currentUser) {
      sendJson(response, 401, { error: 'unauthenticated' });
      return;
    }
    const workspaceId = readString(body, 'workspaceId', 100);
    const membership = getWorkspaceMembership(state, currentUser.id, workspaceId);
    if (!membership || !isAdminRole(membership.role)) {
      sendJson(response, 403, { error: 'forbidden' });
      return;
    }

    const memoryId = readString(body, 'memoryId', 100);
    const approve = body.approve === true;
    const memory = state.memories.find(
      (item) => item.id === memoryId && item.workspaceId === workspaceId,
    );
    if (!memory) {
      sendJson(response, 404, { error: 'memory_not_found' });
      return;
    }

    const reviewed = reviewMemory(state, {
      workspaceId,
      memoryId,
      reviewedBy: currentUser.id,
      approve,
    });
    if (!reviewed) {
      sendJson(response, 409, { error: 'memory_not_draft' });
      return;
    }
    await saveState(state);
    sendJson(response, 200, reviewed);
    return;
  }

  if (method === 'GET' && ['/api/runtimes', '/api/workspace/invites', '/api/audit'].includes(pathname)) {
    if (!currentUser) { sendJson(response, 401, { error: 'unauthenticated' }); return; }
    const query = new URL(request.url ?? '', 'http://localhost').searchParams;
    const membership = getWorkspaceMembership(state, currentUser.id, query.get('workspaceId') ?? undefined);
    if (!membership) { sendJson(response, 403, { error: 'forbidden' }); return; }
    if (pathname === '/api/runtimes') {
      sendJson(response, 200, await runtimeStatuses());
      return;
    }
    if (!isAdminRole(membership.role)) { sendJson(response, 403, { error: 'forbidden' }); return; }
    if (pathname === '/api/workspace/invites') {
      sendJson(response, 200, state.workspaceInvites.filter((invite) => invite.workspaceId === membership.workspaceId)
        .map(({ tokenHash: _tokenHash, ...invite }) => ({ ...invite,
          status: invite.revokedAt ? 'revoked' : invite.usedAt ? 'used' : new Date(invite.expiresAt).getTime() <= Date.now() ? 'expired' : 'pending' })));
    } else {
      const offset = Math.max(0, Number(query.get('offset')) || 0);
      const records = (state.auditLogs ?? []).filter((record) => record.workspaceId === membership.workspaceId).reverse();
      sendJson(response, 200, { records: records.slice(offset, offset + 50), total: records.length });
    }
    return;
  }
  if (method === 'POST' && pathname === '/api/workspace/invites/revoke') {
    if (!currentUser) { sendJson(response, 401, { error: 'unauthenticated' }); return; }
    const membership = getWorkspaceMembership(state, currentUser.id, readString(body, 'workspaceId', 100));
    if (!membership || !isAdminRole(membership.role)) { sendJson(response, 403, { error: 'forbidden' }); return; }
    const invite = state.workspaceInvites.find((item) => item.id === readString(body, 'inviteId', 100) && item.workspaceId === membership.workspaceId);
    if (!invite) { sendJson(response, 404, { error: 'invalid_invitation' }); return; }
    if (invite.usedAt || invite.revokedAt || new Date(invite.expiresAt).getTime() <= Date.now()) {
      sendJson(response, 409, { error: 'invitation_not_pending' }); return;
    }
    invite.revokedAt = new Date().toISOString();
    await saveState(state);
    sendJson(response, 200, { id: invite.id, status: 'revoked' });
    return;
  }
  sendJson(response, 404, { error: 'route_not_found' });
};

export const dispatch = (
  request: IncomingMessage, method: string | undefined, pathname: string,
  body: JsonBody, currentUser: User | null, response: ServerResponse,
) => store.run((draft) => auditContext.run({ actor: currentUser?.id ?? '', action: pathname, body, recorded: false },
  () => dispatchInternal(request, method, pathname, body, currentUser, response, draft)));

const server = createServer(async (request, response) => {
  const origin = request.headers.origin;
  if (origin && !ALLOWED_ORIGINS.has(origin) && request.method !== 'GET') {
    sendJson(response, 403, { error: 'untrusted_origin' });
    return;
  }
  if (!origin && request.headers['sec-fetch-site'] === 'cross-site' && request.method !== 'GET') {
    sendJson(response, 403, { error: 'untrusted_origin' });
    return;
  }
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    response.setHeader('Access-Control-Allow-Origin', origin);
    response.setHeader('Access-Control-Allow-Credentials', 'true');
    response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    response.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  }

  if (request.method === 'OPTIONS') {
    response.writeHead(204);
    response.end();
    return;
  }

  const pathname = new URL(request.url ?? '/', 'http://localhost').pathname;
  try {
    if (request.method === 'GET' && await serveWeb(pathname, response)) return;
    const body = await readBody(request);
    const cookies = parseCookies(request.headers.cookie);
    await store.run((draft) => {
      const user = getSessionUser(draft, cookies['agent_relay_session']);
      return auditContext.run({ actor: user?.id ?? '', action: pathname, body, recorded: false },
        () => dispatchInternal(request, request.method, pathname, body, user, response, draft));
    });
  } catch (error) {
    if (!response.headersSent) {
      if (error instanceof Error && error.message === 'body_too_large') {
        sendJson(response, 413, { error: 'body_too_large' });
        return;
      }
      if (error instanceof SyntaxError) {
        sendJson(response, 400, { error: 'invalid_json' });
      } else if (error instanceof Error && error.message === 'invalid_body') {
        sendJson(response, 422, { error: 'invalid_body' });
      } else {
        console.error('[agent-relay] request failed', pathname, error instanceof Error ? error.message : 'unknown');
        sendJson(response, 500, { error: 'internal_error' });
      }
      return;
    }
    console.error(error);
  }
});

const start = async () => {
  unlockState = await lockStateFile(getStateFile());
  const loaded = await loadState();
  const conversationRecovered = recoverConversations(loaded);
  if (recoverInterruptedRuns(loaded) || conversationRecovered) await persistState(loaded);
  store.replace(loaded);
  const port = Number(process.env.PORT ?? 3011);
  const host = process.env.HOST ?? '127.0.0.1';
  server.listen(port, host, () => {
    console.log(`[agent-relay] API server listening on http://${host}:${port}`);
  });
};

if (process.env.AGENT_RELAY_NO_START !== '1') {
  server.on('error', (error) => {
    console.error('[agent-relay] Listen failed', error.message);
    void unlockState?.().finally(() => process.exit(1));
  });
  void start().catch(async (error) => { console.error('[agent-relay] Startup failed', String(error)); await unlockState?.(); process.exitCode = 1; });
  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    server.close();
    await conversations.shutdown();
    await Promise.allSettled([...runtimeHandles.entries()].map(async ([runId, started]) => {
      const handle = await started;
      await handle.stop();
      await updateRun(runId, (draft) => finishRun(draft, runId, 'stopped', 'API shutting down'));
    }));
    await unlockState?.();
    process.exit(0);
  };
  process.once('SIGTERM', () => void shutdown());
  process.once('SIGINT', () => void shutdown());
}
