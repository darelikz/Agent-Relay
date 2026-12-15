import { fixtureState as initialState } from './fixtures/state';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AgentRelayState } from '@agent-relay/core';
import {
  canOperate,
  getWorkspaceContext,
  isTopicOperator,
  sanitizeWorkspaceState,
} from './authorization';

const makeState = (): AgentRelayState => {
  const state = structuredClone(initialState);
  state.users.push(
    { id: 'user_a', name: 'A', email: 'a@example.com', passwordHash: 'hash-a' },
    { id: 'user_b', name: 'B', email: 'b@example.com', passwordHash: 'hash-b' },
    { id: 'user_c', name: 'C', email: 'c@example.com', passwordHash: 'hash-c' },
  );
  state.workspaces.push({ id: 'ws_b', name: 'Workspace B', createdAt: new Date().toISOString() });
  state.workspaceMembers.push(
    { id: 'member_a', workspaceId: 'ws_demo', userId: 'user_a', role: 'owner' },
    { id: 'member_b', workspaceId: 'ws_demo', userId: 'user_b', role: 'member' },
    { id: 'member_c', workspaceId: 'ws_b', userId: 'user_c', role: 'owner' },
  );
  state.projects.push({ id: 'project_b', workspaceId: 'ws_b', name: 'Project B' });
  state.capabilities.push({
    id: 'capability_a',
    workspaceId: 'ws_demo',
    kind: 'plugin',
    name: 'Workspace A Plugin',
    description: 'Visible in Workspace A',
  });
  state.capabilities.push({
    id: 'capability_b',
    workspaceId: 'ws_b',
    kind: 'skill',
    name: 'Workspace B Skill',
    description: 'Only visible in Workspace B',
  });
  state.agents.push({
    id: 'agent_b',
    workspaceId: 'ws_b',
    name: 'Agent B',
    description: 'Only visible in Workspace B',
    model: 'gpt-5',
    prompt: 'You are Agent B.',
    skills: [],
    plugins: [],
    mcp: [],
    memoryPolicy: 'workspace',
  });
  state.topics.push({
    id: 'topic_a',
    projectId: 'project_demo',
    title: 'Topic A',
    agentProfileId: 'agent_default',
    operatorUserId: 'user_a',
    observerUserIds: ['user_b'],
  });
  state.topics.push({
    id: 'topic_b',
    projectId: 'project_b',
    title: 'Topic B',
    agentProfileId: 'agent_default',
    operatorUserId: 'user_c',
    observerUserIds: [],
  });
  state.runs.push({
    id: 'run_b',
    topicId: 'topic_b',
    agentProfileId: 'agent_b',
    status: 'succeeded',
    runtime: 'codex',
    startedBy: 'user_c',
    startedAt: new Date().toISOString(),
  });
  state.artifacts.push({
    id: 'artifact_b',
    topicId: 'topic_b',
    runId: 'run_b',
    name: 'Workspace B artifact',
    content: 'Only visible in Workspace B',
    createdAt: new Date().toISOString(),
  });
  state.handoffs.push({
    id: 'handoff_b',
    topicId: 'topic_b',
    fromUserId: 'user_c',
    toUserId: 'user_c',
  });
  state.memories.push({
    id: 'memory_b',
    workspaceId: 'ws_b',
    title: 'Memory B',
    content: 'No access from Workspace A',
    tags: [],
    visibility: 'workspace',
    status: 'published',
    createdBy: 'user_c',
    createdAt: new Date().toISOString(),
  });
  state.mcpToolCalls.push({
    id: 'mcp_call_a',
    workspaceId: 'ws_demo',
    topicId: 'topic_a',
    capabilityId: 'capability_a',
    toolName: 'echo',
    arguments: { message: 'A' },
    requestedBy: 'user_a',
    status: 'succeeded',
    result: 'A result',
    createdAt: new Date().toISOString(),
  });
  state.mcpToolCalls.push({
    id: 'mcp_call_b',
    workspaceId: 'ws_b',
    topicId: 'topic_b',
    capabilityId: 'capability_b',
    toolName: 'echo',
    arguments: { message: 'B' },
    requestedBy: 'user_c',
    status: 'pending',
    createdAt: new Date().toISOString(),
  });
  return state;
};

test('workspace roles define who can operate', () => {
  assert.equal(canOperate('owner'), true);
  assert.equal(canOperate('admin'), true);
  assert.equal(canOperate('member'), true);
  assert.equal(canOperate('viewer'), false);
  assert.equal(canOperate(undefined), false);
});

test('member and viewer state hides MCP launch configuration without changing persisted state', () => {
  const state = makeState();
  state.capabilities.push({ id: 'private_mcp', workspaceId: 'ws_demo', kind: 'mcp', name: 'Private MCP', description: 'Tools',
    config: { mcp: { transport: 'stdio', command: 'node', args: ['/private/server', '--token=secret'],
      enabledTools: ['echo'], discoveredTools: [{ name: 'echo' }] } } });
  for (const role of ['member', 'viewer'] as const) {
    const scoped = sanitizeWorkspaceState(state, { id: 'member', workspaceId: 'ws_demo', userId: 'user_b', role });
    const mcp = scoped.capabilities.find((item) => item.id === 'private_mcp')?.config?.mcp;
    assert.deepEqual(mcp?.enabledTools, ['echo']);
    assert.equal(JSON.stringify(scoped).includes('/private/server'), false);
    assert.equal(JSON.stringify(scoped).includes('--token=secret'), false);
  }
  assert.equal(state.capabilities.at(-1)?.config?.mcp?.command, 'node');
  assert.equal(sanitizeWorkspaceState(state, { id: 'owner', workspaceId: 'ws_demo', userId: 'user_a', role: 'owner' })
    .capabilities.at(-1)?.config?.mcp?.command, 'node');
});

test('only the current topic operator can hand off control', () => {
  const state = makeState();
  const topic = state.topics[0];
  if (!topic) throw new Error('test topic missing');

  assert.equal(isTopicOperator(topic, 'user_a'), true);
  assert.equal(isTopicOperator(topic, 'user_b'), false);
});

test('state is filtered to one workspace and removes secrets', () => {
  const state = makeState();
  const membership = state.workspaceMembers.find((member) => member.id === 'member_a');
  if (!membership) throw new Error('test membership missing');

  const scoped = sanitizeWorkspaceState(state, membership);
  const context = getWorkspaceContext(state, membership);

  assert.deepEqual(
    scoped.users.map((user) => user.id),
    ['user_a', 'user_b'],
  );
  assert.equal(scoped.users.every((user) => !('passwordHash' in user)), true);
  assert.deepEqual(scoped.workspaces.map((workspace) => workspace.id), ['ws_demo']);
  assert.deepEqual(scoped.projects.map((project) => project.id), ['project_demo']);
  assert.deepEqual(scoped.capabilities.map((capability) => capability.id), ['capability_a']);
  assert.deepEqual(scoped.agents.map((agent) => agent.id), ['agent_default']);
  assert.deepEqual(scoped.topics.map((topic) => topic.id), ['topic_a']);
  assert.deepEqual(scoped.runs.map((run) => run.id), []);
  assert.deepEqual(scoped.artifacts.map((artifact) => artifact.id), []);
  assert.deepEqual(scoped.handoffs.map((handoff) => handoff.id), []);
  assert.deepEqual(scoped.memories.map((memory) => memory.id), []);
  assert.deepEqual(scoped.mcpToolCalls.map((request) => request.id), ['mcp_call_a']);
  assert.deepEqual(
    scoped.workspaceMembers.map((member) => member.id),
    ['member_a', 'member_b'],
  );
  assert.deepEqual(scoped.sessions, []);
  assert.equal(context.memberUserIds.has('user_a'), true);
  assert.equal(context.memberUserIds.has('user_b'), true);
  assert.equal(context.memberUserIds.has('user_c'), false);
});
