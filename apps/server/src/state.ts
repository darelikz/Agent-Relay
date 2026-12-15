import type {
  AgentProfile,
  AgentRelayState,
  Capability,
  CapabilityConfig,
  CapabilityKind,
  McpToolCallRequest,
  McpTool,
  Workspace,
  WorkspaceInvite,
  WorkspaceMember,
  WorkspaceRole,
  Handoff,
  MemoryItem,
  Project,
  Run,
  RunEvent,
  Topic,
  User,
} from '@agent-relay/core';

const now = () => new Date().toISOString();
const nextId = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 10)}`;

export const initialState: AgentRelayState = {
  users: [],
  sessions: [],
  workspaces: [],
  workspaceMembers: [],
  workspaceInvites: [],
  projects: [],
  capabilities: [],
  agents: [],
  topics: [],
  runs: [],
  events: [],
  artifacts: [],
  handoffs: [],
  memories: [],
  mcpToolCalls: [],
};

export function createWorkspace(
  state: AgentRelayState,
  input: { name: string; ownerUserId: string },
): Workspace {
  const workspace: Workspace = {
    id: nextId('workspace'),
    name: input.name,
    createdAt: now(),
  };
  const membership: WorkspaceMember = {
    id: nextId('member'),
    workspaceId: workspace.id,
    userId: input.ownerUserId,
    role: 'owner',
  };

  state.workspaces.push(workspace);
  state.workspaceMembers.push(membership);
  return workspace;
}

export function addWorkspaceMember(
  state: AgentRelayState,
  input: { workspaceId: string; email: string; role: WorkspaceMember['role'] },
): WorkspaceMember | undefined {
  const workspace = state.workspaces.find((item) => item.id === input.workspaceId);
  const user = state.users.find((item) => item.email === input.email.toLowerCase());
  if (!workspace || !user) return undefined;

  const existing = state.workspaceMembers.find(
    (member) => member.workspaceId === workspace.id && member.userId === user.id,
  );
  if (existing) return existing;

  const membership: WorkspaceMember = {
    id: nextId('member'),
    workspaceId: workspace.id,
    userId: user.id,
    role: input.role,
  };
  state.workspaceMembers.push(membership);
  return membership;
}

export function updateWorkspaceMemberRole(
  state: AgentRelayState,
  input: { workspaceId: string; userId: string; role: WorkspaceMember['role'] },
): WorkspaceMember | undefined {
  const workspace = state.workspaces.find((item) => item.id === input.workspaceId);
  const member = state.workspaceMembers.find(
    (item) => item.workspaceId === input.workspaceId && item.userId === input.userId,
  );
  if (!workspace || !member) return undefined;

  member.role = input.role;
  return member;
}

export function createWorkspaceInvite(
  state: AgentRelayState,
  input: { workspaceId: string; role: WorkspaceRole; createdBy: string; tokenHash: string; expiresAt: string },
): WorkspaceInvite | undefined {
  const workspace = state.workspaces.find((item) => item.id === input.workspaceId);
  if (!workspace) return undefined;

  const invite: WorkspaceInvite = {
    id: nextId('invite'),
    workspaceId: input.workspaceId,
    role: input.role,
    tokenHash: input.tokenHash,
    createdBy: input.createdBy,
    createdAt: now(),
    expiresAt: input.expiresAt,
  };
  state.workspaceInvites.push(invite);
  return invite;
}

export function getWorkspaceInvite(
  state: AgentRelayState,
  tokenHash: string,
): WorkspaceInvite | undefined {
  return state.workspaceInvites.find(
    (invite) =>
      invite.tokenHash === tokenHash &&
      !invite.usedAt &&
      !invite.revokedAt &&
      new Date(invite.expiresAt).getTime() > Date.now(),
  );
}

export function consumeWorkspaceInvite(
  state: AgentRelayState,
  input: { tokenHash: string; userId: string },
): WorkspaceInvite | undefined {
  const invite = state.workspaceInvites.find((item) => item.tokenHash === input.tokenHash);
  if (!invite || invite.usedAt || invite.revokedAt || new Date(invite.expiresAt).getTime() <= Date.now()) {
    return undefined;
  }

  invite.usedAt = now();
  invite.usedBy = input.userId;
  return invite;
}

export function removeWorkspaceMember(
  state: AgentRelayState,
  input: { workspaceId: string; userId: string },
): WorkspaceMember | undefined {
  const workspace = state.workspaces.find((item) => item.id === input.workspaceId);
  const index = state.workspaceMembers.findIndex(
    (item) => item.workspaceId === input.workspaceId && item.userId === input.userId,
  );
  if (!workspace || index === -1) return undefined;

  return state.workspaceMembers.splice(index, 1)[0];
}

export function createProject(
  state: AgentRelayState,
  input: { workspaceId: string; name: string },
): Project | undefined {
  const workspace = state.workspaces.find((item) => item.id === input.workspaceId);
  if (!workspace) return undefined;

  const project: Project = {
    id: nextId('project'),
    workspaceId: workspace.id,
    name: input.name,
  };
  state.projects.push(project);
  return project;
}

export function createCapability(
  state: AgentRelayState,
  input: {
    workspaceId: string;
    kind: CapabilityKind;
    name: string;
    description: string;
    config?: CapabilityConfig;
  },
): Capability | undefined {
  const workspace = state.workspaces.find((item) => item.id === input.workspaceId);
  if (!workspace) return undefined;

  const capability: Capability = {
    id: nextId('capability'),
    workspaceId: input.workspaceId,
    kind: input.kind,
    name: input.name,
    description: input.description,
    config: input.config,
  };
  state.capabilities.push(capability);
  return capability;
}

export function updateCapabilityMcpTools(
  state: AgentRelayState,
  input: { workspaceId: string; capabilityId: string; tools: McpTool[] },
): Capability | undefined {
  const capability = state.capabilities.find(
    (item) =>
      item.id === input.capabilityId &&
      item.workspaceId === input.workspaceId &&
      item.kind === 'mcp',
  );
  if (!capability?.config?.mcp) return undefined;

  capability.config.mcp.discoveredTools = input.tools;
  capability.config.mcp.enabledTools = input.tools.map((tool) => tool.name);
  return capability;
}

const isTopicInWorkspaceState = (
  state: AgentRelayState,
  workspaceId: string,
  topicId: string,
): boolean => {
  const topic = state.topics.find((item) => item.id === topicId);
  if (!topic) return false;
  const project = state.projects.find(
    (item) => item.id === topic.projectId && item.workspaceId === workspaceId,
  );
  return project !== undefined;
};

const appendMcpToolCallEvent = (
  state: AgentRelayState,
  request: McpToolCallRequest,
  type: 'tool_call_requested' | 'tool_call_approved' | 'tool_call_rejected' | 'tool_called' | 'tool_result' | 'tool_failed',
  content: string,
) => {
  state.events.push({
    id: nextId('event'),
    topicId: request.topicId,
    runId: request.runId,
    type,
    content,
    createdAt: now(),
  });
};

export function createMcpToolCallRequest(
  state: AgentRelayState,
  input: {
    workspaceId: string;
    topicId: string;
    runId?: string;
    capabilityId: string;
    toolName: string;
    arguments: Record<string, unknown>;
    requestedBy: string;
  },
): McpToolCallRequest | undefined {
  const capability = state.capabilities.find(
    (item) =>
      item.id === input.capabilityId &&
      item.workspaceId === input.workspaceId &&
      item.kind === 'mcp',
  );
  if (!capability?.config?.mcp) return undefined;
  if (!isTopicInWorkspaceState(state, input.workspaceId, input.topicId)) return undefined;
  if (!capability.config.mcp.enabledTools.includes(input.toolName)) return undefined;

  const request: McpToolCallRequest = {
    id: nextId('mcp_tool_call'),
    workspaceId: input.workspaceId,
    topicId: input.topicId,
    ...(input.runId ? { runId: input.runId } : {}),
    capabilityId: capability.id,
    toolName: input.toolName,
    arguments: input.arguments,
    requestedBy: input.requestedBy,
    status: 'pending',
    createdAt: now(),
  };
  state.mcpToolCalls.push(request);
  appendMcpToolCallEvent(
    state,
    request,
    'tool_call_requested',
    `${input.requestedBy} requested MCP tool "${input.toolName}" via ${capability.name}`,
  );
  return request;
}

export function reviewMcpToolCall(
  state: AgentRelayState,
  input: { workspaceId: string; requestId: string; reviewedBy: string; approve: boolean },
): McpToolCallRequest | undefined {
  const request = state.mcpToolCalls.find(
    (item) => item.id === input.requestId && item.workspaceId === input.workspaceId,
  );
  if (!request || request.status !== 'pending') return undefined;

  request.status = input.approve ? 'approved' : 'rejected';
  request.reviewedBy = input.reviewedBy;
  request.reviewedAt = now();
  appendMcpToolCallEvent(
    state,
    request,
    input.approve ? 'tool_call_approved' : 'tool_call_rejected',
    `${input.reviewedBy} ${input.approve ? 'approved' : 'rejected'} MCP tool "${request.toolName}"`,
  );
  return request;
}

export function markMcpToolCallRunning(
  state: AgentRelayState,
  input: { workspaceId: string; requestId: string },
): McpToolCallRequest | undefined {
  const request = state.mcpToolCalls.find(
    (item) => item.id === input.requestId && item.workspaceId === input.workspaceId,
  );
  if (!request || request.status !== 'approved') return undefined;

  request.status = 'running';
  appendMcpToolCallEvent(
    state,
    request,
    'tool_called',
    `Executing MCP tool "${request.toolName}"`,
  );
  return request;
}

export function completeMcpToolCall(
  state: AgentRelayState,
  input: { workspaceId: string; requestId: string; result?: string; error?: string },
): McpToolCallRequest | undefined {
  const request = state.mcpToolCalls.find(
    (item) => item.id === input.requestId && item.workspaceId === input.workspaceId,
  );
  if (!request || (request.status !== 'running' && request.status !== 'approved')) return undefined;

  if (input.error) {
    request.status = 'failed';
    request.error = input.error;
    appendMcpToolCallEvent(
      state,
      request,
      'tool_failed',
      `MCP tool "${request.toolName}" failed: ${input.error}`,
    );
  } else {
    request.status = 'succeeded';
    request.result = input.result;
    appendMcpToolCallEvent(
      state,
      request,
      'tool_result',
      `MCP tool "${request.toolName}" result: ${input.result ?? ''}`,
    );
  }
  request.finishedAt = now();
  return request;
}

export function createAgent(
  state: AgentRelayState,
  input: {
    workspaceId: string;
    name: string;
    description: string;
    model: string;
    prompt: string;
    memoryPolicy: AgentProfile['memoryPolicy'];
    skills?: string[];
    plugins?: string[];
    mcp?: string[];
  },
): AgentProfile | undefined {
  const workspace = state.workspaces.find((item) => item.id === input.workspaceId);
  if (!workspace) return undefined;

  const agent: AgentProfile = {
    id: nextId('agent'),
    workspaceId: workspace.id,
    name: input.name,
    description: input.description,
    model: input.model,
    prompt: input.prompt,
    skills: input.skills ?? [],
    plugins: input.plugins ?? [],
    mcp: input.mcp ?? [],
    memoryPolicy: input.memoryPolicy,
  };
  state.agents.push(agent);
  return agent;
}

export function createTopic(
  state: AgentRelayState,
  input: { projectId: string; title: string; agentProfileId: string; operatorUserId: string; observerUserIds?: string[] },
): Topic {
  const topic: Topic = {
    id: nextId('topic'),
    projectId: input.projectId,
    title: input.title,
    agentProfileId: input.agentProfileId,
    operatorUserId: input.operatorUserId,
    observerUserIds: input.observerUserIds ?? ['user_b'],
  };
  state.topics.push(topic);
  state.events.push({
    id: nextId('event'),
    topicId: topic.id,
    type: 'topic_created',
    content: `Topic "${topic.title}" created`,
    createdAt: now(),
  });
  return topic;
}

export function startRun(
  state: AgentRelayState,
  input: { topicId: string; runtime: Run['runtime']; startedBy: string },
): Run {
  const run: Run = {
    id: nextId('run'),
    topicId: input.topicId,
    agentProfileId: state.topics.find((topic) => topic.id === input.topicId)?.agentProfileId ?? 'agent_default',
    status: 'running',
    runtime: input.runtime,
    startedBy: input.startedBy,
    startedAt: now(),
  };
  state.runs.push(run);
  state.events.push({
    id: nextId('event'),
    topicId: input.topicId,
    runId: run.id,
    type: 'run_started',
    content: `Run started with ${run.runtime}`,
    createdAt: now(),
  });
  return run;
}

export function completeRun(state: AgentRelayState, runId: string, topicId: string): Run | undefined {
  const run = state.runs.find((item) => item.id === runId && item.topicId === topicId);
  return run ? finishRun(state, run.id, 'succeeded', 'Run completed') : undefined;
}

export function finishRun(
  state: AgentRelayState, runId: string, status: 'succeeded' | 'failed' | 'stopped', message: string,
): Run | undefined {
  const run = state.runs.find((item) => item.id === runId);
  if (!run) return undefined;
  if (run.finishedAt || ['succeeded', 'failed', 'stopped'].includes(run.status)) return run;
  const topicId = run.topicId;
  run.status = status;
  run.finishedAt = now();
  state.events.push({
    id: nextId('event'),
    topicId,
    runId: run.id,
    type: 'run_completed',
    content: message,
    createdAt: now(),
  });
  const output = state.events
    .filter((event) => event.runId === run.id && event.type === 'agent_output')
    .map((event) => event.content)
    .join('\n');
  state.artifacts.push({
    id: nextId('artifact'),
    topicId,
    runId: run.id,
    name: `Run ${run.id} result`,
    content: output || 'No agent output',
    createdAt: now(),
  });
  state.events.push({
    id: nextId('event'),
    topicId,
    runId: run.id,
    type: 'artifact_created',
    content: `Artifact created: Run ${run.id} result`,
    createdAt: now(),
  });
  return run;
}

export function recoverInterruptedRuns(state: AgentRelayState): number {
  const interrupted = state.runs.filter((run) => ['queued', 'running', 'waiting'].includes(run.status));
  for (const run of interrupted) finishRun(state, run.id, 'failed', 'Runtime interrupted by API restart; not automatically retried');
  return interrupted.length;
}

export function handoff(
  state: AgentRelayState,
  input: { topicId: string; fromUserId: string; toUserId: string },
): Handoff | undefined {
  const topic = state.topics.find((item) => item.id === input.topicId);
  if (!topic) return undefined;
  const handoff: Handoff = {
    id: nextId('handoff'),
    topicId: input.topicId,
    fromUserId: input.fromUserId,
    toUserId: input.toUserId,
  };
  state.handoffs.push(handoff);
  state.events.push({
    id: nextId('event'),
    topicId: input.topicId,
    type: 'handoff_created',
    content: `Handoff created from ${input.fromUserId} to ${input.toUserId}`,
    createdAt: now(),
  });
  return handoff;
}

export function acceptHandoff(state: AgentRelayState, handoffId: string): Handoff | undefined {
  const record = state.handoffs.find((item) => item.id === handoffId);
  if (!record || record.acceptedAt || record.cancelledAt) return undefined;
  const topic = state.topics.find((item) => item.id === record.topicId);
  if (!topic || topic.operatorUserId !== record.fromUserId) return undefined;
  record.acceptedAt = now();
  if (topic) {
    topic.operatorUserId = record.toUserId;
  }
  state.events.push({
    id: nextId('event'),
    topicId: record.topicId,
    type: 'handoff_accepted',
    content: `Handoff accepted by ${record.toUserId}`,
    createdAt: now(),
  });
  return record;
}

export function saveMemory(
  state: AgentRelayState,
  input: {
    workspaceId: string;
    topicId: string;
    title: string;
    content: string;
    createdBy: string;
    tags?: string[];
    visibility: 'workspace' | 'project';
  },
): MemoryItem {
  const topic = state.topics.find((item) => item.id === input.topicId);
  const memory: MemoryItem = {
    id: nextId('memory'),
    workspaceId: input.workspaceId,
    topicId: input.topicId,
    ...(topic ? { projectId: topic.projectId } : {}),
    title: input.title,
    content: input.content,
    tags: input.tags ?? [],
    visibility: input.visibility,
    status: 'draft',
    createdBy: input.createdBy,
    createdAt: now(),
  };
  state.memories.push(memory);
  state.events.push({
    id: nextId('event'),
    topicId: input.topicId,
    type: 'memory_saved',
    content: `${input.createdBy} proposed team memory: ${input.title}`,
    createdAt: now(),
  });
  return memory;
}

export function reviewMemory(
  state: AgentRelayState,
  input: {
    workspaceId: string;
    memoryId: string;
    reviewedBy: string;
    approve: boolean;
  },
): MemoryItem | undefined {
  const memory = state.memories.find(
    (item) => item.id === input.memoryId && item.workspaceId === input.workspaceId,
  );
  if (!memory || memory.status !== 'draft') return undefined;

  memory.status = input.approve ? 'published' : 'rejected';
  memory.reviewedBy = input.reviewedBy;
  memory.reviewedAt = now();
  state.events.push({
    id: nextId('event'),
    topicId: memory.topicId ?? '',
    type: 'memory_reviewed',
    content: `${input.reviewedBy} ${input.approve ? 'published' : 'rejected'} team memory: ${memory.title}`,
    createdAt: now(),
  });
  return memory;
}
