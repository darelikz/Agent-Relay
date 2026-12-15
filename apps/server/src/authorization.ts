import type { AgentRelayState, PublicCapability, Topic, WorkspaceMember } from '@agent-relay/core';
import { sanitizeUser, type PublicUser } from './auth';

export interface WorkspaceContext {
  membership: WorkspaceMember;
  memberUserIds: Set<string>;
  topicIds: Set<string>;
  projectIds: Set<string>;
  runIds: Set<string>;
  handoffIds: Set<string>;
}

export type PublicAgentRelayState = Omit<AgentRelayState, 'users' | 'workspaceInvites' | 'capabilities'> & {
  users: PublicUser[];
  capabilities: PublicCapability[];
};

export const canOperate = (role: WorkspaceMember['role'] | undefined): boolean =>
  role === 'owner' || role === 'admin' || role === 'member';

export const getPrimaryWorkspaceMembership = (
  state: AgentRelayState,
  userId: string,
): WorkspaceMember | null =>
  state.workspaceMembers.find((member) => member.userId === userId) ?? null;

export const getWorkspaceMembership = (
  state: AgentRelayState,
  userId: string,
  workspaceId?: string,
): WorkspaceMember | null => {
  if (!workspaceId) return getPrimaryWorkspaceMembership(state, userId);
  return (
    state.workspaceMembers.find(
      (member) => member.userId === userId && member.workspaceId === workspaceId,
    ) ?? null
  );
};

export const getWorkspaceContext = (
  state: AgentRelayState,
  membership: WorkspaceMember,
): WorkspaceContext => {
  const members = state.workspaceMembers.filter(
    (member) => member.workspaceId === membership.workspaceId,
  );
  const projectIds = new Set(
    state.projects
      .filter((project) => project.workspaceId === membership.workspaceId)
      .map((project) => project.id),
  );
  const topicIds = new Set(
    state.topics.filter((topic) => projectIds.has(topic.projectId)).map((topic) => topic.id),
  );
  const runIds = new Set(
    state.runs.filter((run) => topicIds.has(run.topicId)).map((run) => run.id),
  );
  const handoffIds = new Set(
    state.handoffs.filter((handoff) => topicIds.has(handoff.topicId)).map((handoff) => handoff.id),
  );

  return {
    membership,
    memberUserIds: new Set(members.map((member) => member.userId)),
    projectIds,
    topicIds,
    runIds,
    handoffIds,
  };
};

export const isTopicOperator = (topic: Topic | undefined, userId: string): boolean =>
  topic?.operatorUserId === userId;

export const isTopicInWorkspace = (
  topic: Topic | undefined,
  context: WorkspaceContext,
): topic is Topic =>
  topic !== undefined && context.topicIds.has(topic.id);

export const isProjectInWorkspace = (
  projectId: string,
  context: WorkspaceContext,
): boolean => context.projectIds.has(projectId);

export const isAgentInWorkspace = (
  state: AgentRelayState,
  agentProfileId: string,
  context: WorkspaceContext,
): boolean =>
  state.agents.some(
    (agent) =>
      agent.id === agentProfileId && agent.workspaceId === context.membership.workspaceId,
  );

export const isWorkspaceMember = (userId: string, context: WorkspaceContext): boolean =>
  context.memberUserIds.has(userId);

export const isOperableMember = (
  state: AgentRelayState,
  userId: string,
  context: WorkspaceContext,
): boolean => {
  const member = state.workspaceMembers.find(
    (item) => item.workspaceId === context.membership.workspaceId && item.userId === userId,
  );
  return member !== undefined && canOperate(member.role);
};

export const sanitizeWorkspaceState = (
  state: AgentRelayState,
  membership: WorkspaceMember,
): PublicAgentRelayState => {
  const context = getWorkspaceContext(state, membership);
  const workspaceId = membership.workspaceId;
  const canManage = membership.role === 'owner' || membership.role === 'admin';
  const publicCapabilities: PublicCapability[] = state.capabilities
    .filter((capability) => capability.workspaceId === workspaceId)
    .map((capability) => {
      if (canManage || !capability.config?.mcp) return structuredClone(capability);
      const { command: _command, args: _args, ...mcp } = capability.config.mcp;
      return { ...capability, config: { ...capability.config, mcp } };
    });
  const memberUserIds = new Set(
    state.workspaceMembers
      .filter((member) => member.workspaceId === workspaceId)
      .map((member) => member.userId),
  );

  return {
    users: state.users.filter((user) => memberUserIds.has(user.id)).map(sanitizeUser),
    sessions: [],
    workspaces: state.workspaces.filter((workspace) => workspace.id === workspaceId),
    workspaceMembers: state.workspaceMembers.filter(
      (member) => member.workspaceId === workspaceId,
    ),
    projects: state.projects.filter((project) => context.projectIds.has(project.id)),
    capabilities: publicCapabilities,
    agents: state.agents.filter((agent) => agent.workspaceId === workspaceId),
    topics: state.topics.filter((topic) => context.topicIds.has(topic.id)),
    runs: state.runs.filter((run) => context.runIds.has(run.id)),
    events: state.events.filter((event) => context.topicIds.has(event.topicId)),
    artifacts: state.artifacts.filter((artifact) => context.topicIds.has(artifact.topicId)),
    handoffs: state.handoffs.filter((handoff) => context.handoffIds.has(handoff.id)),
    memories: state.memories.filter((memory) => memory.workspaceId === workspaceId),
    mcpToolCalls: state.mcpToolCalls.filter((request) => request.workspaceId === workspaceId),
    messages: (state.messages ?? []).filter((message) => context.topicIds.has(message.topicId)),
    conversationRequests: (state.conversationRequests ?? []).filter((request) => context.topicIds.has(request.topicId)),
    auditLogs: membership.role === 'owner' || membership.role === 'admin'
      ? (state.auditLogs ?? []).filter((record) => record.workspaceId === workspaceId) : [],
  };
};
