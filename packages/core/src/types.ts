export type WorkspaceRole = 'owner' | 'admin' | 'member' | 'viewer';
export type CapabilityKind = 'plugin' | 'skill' | 'mcp';
export type TopicRuntimeRole = 'operator' | 'observer';
export type RunStatus = 'queued' | 'running' | 'waiting' | 'succeeded' | 'failed' | 'stopped';
export type RuntimeName = 'codex' | 'opencode' | 'claude-code' | 'codebuddy';
export type MemoryStatus = 'draft' | 'published' | 'rejected';
export type EventType =
  | 'topic_created'
  | 'project_created'
  | 'agent_created'
  | 'run_started'
  | 'capability_activated'
  | 'agent_output'
  | 'artifact_created'
  | 'run_completed'
  | 'handoff_created'
  | 'handoff_accepted'
  | 'handoff_cancelled'
  | 'memory_saved'
  | 'memory_reviewed'
  | 'memory_injected'
  | 'tool_call_requested'
  | 'tool_call_approved'
  | 'tool_call_rejected'
  | 'tool_called'
  | 'tool_result'
  | 'tool_failed';

export interface McpTool {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

export interface McpConfig {
  transport: 'stdio';
  command: string;
  args: string[];
  enabledTools: string[];
  discoveredTools: McpTool[];
}

export type McpToolCallStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'running'
  | 'succeeded'
  | 'failed';

export interface McpToolCallRequest {
  id: string;
  workspaceId: string;
  topicId: string;
  runId?: string;
  capabilityId: string;
  toolName: string;
  arguments: Record<string, unknown>;
  requestedBy: string;
  reviewedBy?: string;
  status: McpToolCallStatus;
  result?: string;
  error?: string;
  createdAt: string;
  reviewedAt?: string;
  finishedAt?: string;
}

export interface CapabilityConfig {
  instructions?: string;
  mcp?: McpConfig;
}

export interface Workspace {
  id: string;
  name: string;
  createdAt: string;
}

export interface WorkspaceMember {
  id: string;
  workspaceId: string;
  userId: string;
  role: WorkspaceRole;
}

export interface WorkspaceInvite {
  id: string;
  workspaceId: string;
  role: WorkspaceRole;
  tokenHash: string;
  createdBy: string;
  createdAt: string;
  expiresAt: string;
  usedAt?: string;
  revokedAt?: string;
  usedBy?: string;
}

export interface Project {
  id: string;
  workspaceId: string;
  name: string;
}

export interface Capability {
  id: string;
  workspaceId: string;
  kind: CapabilityKind;
  name: string;
  description: string;
  config?: CapabilityConfig;
}

export interface AgentProfile {
  id: string;
  workspaceId: string;
  name: string;
  description: string;
  model: string;
  prompt: string;
  skills: string[];
  plugins: string[];
  mcp: string[];
  memoryPolicy: 'workspace' | 'project' | 'topic';
}

export type PublicCapability = Omit<Capability, 'config'> & {
  config?: { instructions?: string; mcp?: Omit<McpConfig, 'command' | 'args'> & {
    command?: string;
    args?: string[];
  } };
};

export interface Topic {
  id: string;
  projectId: string;
  title: string;
  agentProfileId: string;
  operatorUserId: string;
  observerUserIds: string[];
  conversationPaused?: boolean;
}

export type ConversationStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled' | 'stopped';

export interface ConversationMessage {
  id: string;
  topicId: string;
  requestId: string;
  role: 'user' | 'assistant';
  userId?: string;
  content: string;
  createdAt: string;
}

export interface ConversationRequest {
  id: string;
  clientId: string;
  topicId: string;
  userId: string;
  runtime: RuntimeName;
  status: ConversationStatus;
  createdAt: string;
  runId?: string;
  error?: string;
  contextTruncated?: boolean;
}

export interface RunEvent {
  id: string;
  topicId: string;
  runId?: string;
  type: EventType;
  content: string;
  createdAt: string;
}

export interface Handoff {
  id: string;
  topicId: string;
  fromUserId: string;
  toUserId: string;
  acceptedAt?: string;
  cancelledAt?: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
}

export interface Run {
  id: string;
  topicId: string;
  agentProfileId: string;
  status: RunStatus;
  runtime: RuntimeName;
  startedBy: string;
  startedAt: string;
  finishedAt?: string;
  agentSnapshot?: AgentProfile;
}

export interface Artifact {
  id: string;
  topicId: string;
  runId: string;
  name: string;
  content: string;
  createdAt: string;
}

export interface MemoryItem {
  id: string;
  workspaceId: string;
  projectId?: string;
  topicId?: string;
  title: string;
  content: string;
  tags: string[];
  visibility: 'private' | 'workspace' | 'project';
  status: MemoryStatus;
  createdBy: string;
  reviewedBy?: string;
  createdAt: string;
  reviewedAt?: string;
}

export type RuntimeEvent =
  | { type: 'started'; at: string }
  | { type: 'log'; level: 'info' | 'error'; message: string; raw?: string; at: string }
  | { type: 'completed'; exitCode: number | null; at: string };

export interface RuntimeStartInput {
  prompt: string;
  cwd?: string;
  model?: string;
}

export interface RuntimeHandle {
  readonly runId: string;
  stop(): Promise<void>;
  stream(): AsyncGenerator<RuntimeEvent, void, void>;
}

export interface RuntimeAdapter {
  readonly name: RuntimeName;
  start(input: RuntimeStartInput): Promise<RuntimeHandle>;
}

export interface AgentRelayState {
  users: User[];
  sessions: SessionRecord[];
  workspaces: Workspace[];
  workspaceMembers: WorkspaceMember[];
  workspaceInvites: WorkspaceInvite[];
  projects: Project[];
  capabilities: Capability[];
  agents: AgentProfile[];
  topics: Topic[];
  runs: Run[];
  events: RunEvent[];
  artifacts: Artifact[];
  handoffs: Handoff[];
  memories: MemoryItem[];
  mcpToolCalls: McpToolCallRequest[];
  auditLogs?: AuditRecord[];
  messages?: ConversationMessage[];
  conversationRequests?: ConversationRequest[];
}

export interface AuditRecord {
  id: string;
  workspaceId: string;
  actorUserId: string;
  action: string;
  targetId: string;
  createdAt: string;
  outcome: 'succeeded';
}

export interface SessionRecord {
  id: string;
  userId: string;
  tokenHash: string;
  createdAt: string;
  expiresAt: string;
}

