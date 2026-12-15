import { fixtureState as initialState } from './fixtures/state';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  acceptHandoff,
  addWorkspaceMember,
  createWorkspace,
  createAgent,
  createCapability,
  createMcpToolCallRequest,
  createProject,
  completeRun,
  completeMcpToolCall,
  createWorkspaceInvite,
  createTopic,
  handoff,
  markMcpToolCallRunning,
  reviewMcpToolCall,
  saveMemory,
  reviewMemory,
  startRun,
  removeWorkspaceMember,
  getWorkspaceInvite,
  consumeWorkspaceInvite,
  updateWorkspaceMemberRole,
  updateCapabilityMcpTools,
} from './state';

test('workspace can be created and members added', () => {
  const state = structuredClone(initialState);
  state.users.push({
    id: 'user_b',
    name: 'B',
    email: 'b@example.com',
    passwordHash: 'hash-b',
  });
  const workspace = createWorkspace(state, {
    name: 'New Workspace',
    ownerUserId: 'user_a',
  });

  assert.equal(workspace.name, 'New Workspace');
  assert.equal(state.workspaceMembers[0]?.role, 'owner');

  const membership = addWorkspaceMember(state, {
    workspaceId: workspace.id,
    email: 'b@example.com',
    role: 'member',
  });
  assert.equal(membership?.role, 'member');

  const updatedMembership = updateWorkspaceMemberRole(state, {
    workspaceId: workspace.id,
    userId: 'user_b',
    role: 'viewer',
  });
  assert.equal(updatedMembership?.role, 'viewer');

  const removedMembership = removeWorkspaceMember(state, {
    workspaceId: workspace.id,
    userId: 'user_b',
  });
  assert.equal(removedMembership?.userId, 'user_b');
  assert.equal(state.workspaceMembers.some((member) => member.userId === 'user_b'), false);
});

test('project and agent can be created inside a workspace', () => {
  const state = structuredClone(initialState);
  const project = createProject(state, { workspaceId: 'ws_demo', name: 'New Project' });
  const agent = createAgent(state, {
    workspaceId: 'ws_demo',
    name: 'New Agent',
    description: 'Test agent',
    model: 'gpt-5',
    prompt: 'You are a test agent.',
    memoryPolicy: 'workspace',
  });

  assert.equal(project?.name, 'New Project');
  assert.equal(agent?.name, 'New Agent');
  assert.equal(agent?.memoryPolicy, 'workspace');
});

test('capability and agent capability binding can be created', () => {
  const state = structuredClone(initialState);
  const skill = createCapability(state, {
    workspaceId: 'ws_demo',
    kind: 'skill',
    name: 'Demo Skill',
    description: 'A demo skill',
    config: {
      instructions: 'Use the delivery checklist format.',
    },
  });
  const plugin = createCapability(state, {
    workspaceId: 'ws_demo',
    kind: 'plugin',
    name: 'Demo Plugin',
    description: 'A demo plugin',
  });
  const mcp = createCapability(state, {
    workspaceId: 'ws_demo',
    kind: 'mcp',
    name: 'Demo MCP',
    description: 'A demo MCP connector',
    config: {
      mcp: {
        transport: 'stdio',
        command: 'node',
        args: ['server.js'],
        enabledTools: [],
        discoveredTools: [],
      },
    },
  });

  const agent = createAgent(state, {
    workspaceId: 'ws_demo',
    name: 'Capability Agent',
    description: 'Agent with capabilities',
    model: 'gpt-5',
    prompt: 'You are a capability agent.',
    memoryPolicy: 'workspace',
    skills: [skill!.id],
    plugins: [plugin!.id],
    mcp: [mcp!.id],
  });

  assert.deepEqual(agent?.skills, [skill?.id]);
  assert.deepEqual(agent?.plugins, [plugin?.id]);
  assert.deepEqual(agent?.mcp, [mcp?.id]);
  assert.equal(skill?.config?.instructions, 'Use the delivery checklist format.');
  assert.equal(skill?.config?.instructions, 'Use the delivery checklist format.');

  const updated = updateCapabilityMcpTools(state, {
    workspaceId: 'ws_demo',
    capabilityId: mcp!.id,
    tools: [{ name: 'echo', description: 'Echo a message' }],
  });

  assert.deepEqual(updated?.config?.mcp?.discoveredTools, [
    { name: 'echo', description: 'Echo a message' },
  ]);
  assert.deepEqual(updated?.config?.mcp?.enabledTools, ['echo']);
});

test('mcp tool calls move through request, review, and execution states', () => {
  const state = structuredClone(initialState);
  const topic = createTopic(state, {
    projectId: 'project_demo',
    title: 'MCP tool call topic',
    agentProfileId: 'agent_default',
    operatorUserId: 'user_a',
  });
  const mcp = createCapability(state, {
    workspaceId: 'ws_demo',
    kind: 'mcp',
    name: 'Echo MCP',
    description: 'Echo tools',
    config: {
      mcp: {
        transport: 'stdio',
        command: 'node',
        args: ['server.js'],
        enabledTools: ['echo'],
        discoveredTools: [{ name: 'echo' }],
      },
    },
  });
  if (!mcp) throw new Error('mcp capability missing');

  const disabled = createMcpToolCallRequest(state, {
    workspaceId: 'ws_demo',
    topicId: topic.id,
    capabilityId: mcp.id,
    toolName: 'unknown',
    arguments: {},
    requestedBy: 'user_a',
  });
  assert.equal(disabled, undefined);

  const request = createMcpToolCallRequest(state, {
    workspaceId: 'ws_demo',
    topicId: topic.id,
    capabilityId: mcp.id,
    toolName: 'echo',
    arguments: { message: 'hello' },
    requestedBy: 'user_a',
  });
  if (!request) throw new Error('tool call request missing');
  assert.equal(request.status, 'pending');

  const approved = reviewMcpToolCall(state, {
    workspaceId: 'ws_demo',
    requestId: request.id,
    reviewedBy: 'user_admin',
    approve: true,
  });
  assert.equal(approved?.status, 'approved');
  assert.equal(approved?.reviewedBy, 'user_admin');
  assert.equal(
    reviewMcpToolCall(state, {
      workspaceId: 'ws_demo',
      requestId: request.id,
      reviewedBy: 'user_admin',
      approve: false,
    }),
    undefined,
  );

  const running = markMcpToolCallRunning(state, {
    workspaceId: 'ws_demo',
    requestId: request.id,
  });
  assert.equal(running?.status, 'running');

  const completed = completeMcpToolCall(state, {
    workspaceId: 'ws_demo',
    requestId: request.id,
    result: '{"ok":true}',
  });
  assert.equal(completed?.status, 'succeeded');
  assert.equal(completed?.result, '{"ok":true}');

  assert.deepEqual(
    state.events
      .filter((event) => event.type.startsWith('tool_'))
      .map((event) => event.type),
    [
      'tool_call_requested',
      'tool_call_approved',
      'tool_called',
      'tool_result',
    ],
  );
});

test('workspace invitation can be created and consumed once', () => {
  const state = structuredClone(initialState);
  const workspace = createWorkspace(state, {
    name: 'Invite Workspace',
    ownerUserId: 'user_a',
  });
  const invite = createWorkspaceInvite(state, {
    workspaceId: workspace.id,
    role: 'member',
    createdBy: 'user_a',
    tokenHash: 'invite-token-hash',
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
  });

  assert.equal(getWorkspaceInvite(state, 'invite-token-hash')?.id, invite?.id);

  const consumedInvite = consumeWorkspaceInvite(state, {
    tokenHash: 'invite-token-hash',
    userId: 'user_b',
  });
  assert.equal(consumedInvite?.usedBy, 'user_b');
  assert.equal(getWorkspaceInvite(state, 'invite-token-hash'), undefined);
  assert.equal(
    consumeWorkspaceInvite(state, { tokenHash: 'invite-token-hash', userId: 'user_c' }),
    undefined,
  );

  const expiredInvite = createWorkspaceInvite(state, {
    workspaceId: workspace.id,
    role: 'viewer',
    createdBy: 'user_a',
    tokenHash: 'expired-token-hash',
    expiresAt: new Date(Date.now() - 1_000).toISOString(),
  });
  assert.equal(expiredInvite?.id !== undefined, true);
  assert.equal(getWorkspaceInvite(state, 'expired-token-hash'), undefined);
});

test('topic, run, handoff, and memory lifecycle', async () => {
  const state = structuredClone(initialState);

  const topic = createTopic(state, {
    projectId: 'project_demo',
    title: 'Demo topic',
    agentProfileId: 'agent_default',
    operatorUserId: 'user_a',
    observerUserIds: ['user_b'],
  });
  assert.equal(topic.operatorUserId, 'user_a');
  assert.deepEqual(topic.observerUserIds, ['user_b']);

  const run = startRun(state, {
    topicId: topic.id,
    runtime: 'codex',
    startedBy: 'user_a',
  });
  assert.equal(run.status, 'running');
  assert.equal(run.runtime, 'codex');

  state.events.push({
    id: 'event_agent_output',
    topicId: topic.id,
    runId: run.id,
    type: 'agent_output',
    content: 'Real agent output',
    createdAt: new Date().toISOString(),
  });

  const completedRun = completeRun(state, run.id, topic.id);
  assert.equal(completedRun?.status, 'succeeded');
  assert.equal(state.artifacts[0]?.name, `Run ${run.id} result`);
  assert.equal(state.artifacts[0]?.content, 'Real agent output');
  assert.equal(
    state.events.some((event) => event.type === 'artifact_created'),
    true,
  );

  const handoffRecord = handoff(state, {
    topicId: topic.id,
    fromUserId: 'user_a',
    toUserId: 'user_b',
  });
  assert.equal(handoffRecord?.toUserId, 'user_b');

  const accepted = acceptHandoff(state, handoffRecord!.id);
  assert.equal(accepted?.acceptedAt !== undefined, true);
  assert.equal(topic.operatorUserId, 'user_b');

  const memory = saveMemory(state, {
    workspaceId: 'ws_demo',
    topicId: topic.id,
    title: 'Demo memory',
    content: 'Done',
    createdBy: 'user_b',
    tags: ['delivery'],
    visibility: 'project',
  });
  assert.equal(memory.visibility, 'project');
  assert.equal(memory.status, 'draft');
  assert.equal(memory.projectId, 'project_demo');

  const reviewed = reviewMemory(state, {
    workspaceId: 'ws_demo',
    memoryId: memory.id,
    reviewedBy: 'user_a',
    approve: true,
  });
  assert.equal(reviewed?.status, 'published');
  assert.equal(reviewed?.reviewedBy, 'user_a');
  assert.equal(
    reviewMemory(state, {
      workspaceId: 'ws_demo',
      memoryId: memory.id,
      reviewedBy: 'user_a',
      approve: false,
    }),
    undefined,
  );
});
