import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { RuntimeAdapter } from '@agent-relay/core';
import { fixtureState } from './fixtures/state';
import { StateStore } from './stateCommit';
import { ConversationService } from './conversationService';
import { conversationRoute } from './conversationRoutes';
import { recoverConversations } from './conversation';

test('shared queue runs as each author and carries prior replies without needing handoff', async () => {
  const state = structuredClone(fixtureState);
  const owner = { id: 'a', name: 'A', email: 'a@example.test', passwordHash: 'hash' };
  const member = { ...owner, id: 'b', name: 'B' };
  const viewer = { ...owner, id: 'v' };
  state.users.push(owner, member, viewer);
  state.workspaceMembers.push({ id: 'a', userId: 'a', workspaceId: 'ws_demo', role: 'owner' },
    { id: 'b', userId: 'b', workspaceId: 'ws_demo', role: 'member' },
    { id: 'v', userId: 'v', workspaceId: 'ws_demo', role: 'viewer' });
  state.topics.push({ id: 'chat', projectId: 'project_demo', title: 'Shared', agentProfileId: 'agent_default', operatorUserId: 'a', observerUserIds: [] });
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const prompts: string[] = [];
  let running = 0;
  let maximum = 0;
  const adapter: RuntimeAdapter = { name: 'codex', async start(input) {
    const index = prompts.length;
    prompts.push(input.prompt);
    maximum = Math.max(maximum, ++running);
    return { runId: String(index), async stop() { release(); }, async *stream() {
      if (index === 0) await gate;
      yield { type: 'log', level: 'info', message: index === 0 ? 'FIRST_ANSWER' : 'SECOND_ANSWER', at: new Date().toISOString() };
      running -= 1;
      yield { type: 'completed', exitCode: 0, at: new Date().toISOString() };
    } };
  } };
  const store = new StateStore(state, async () => {});
  const commit = (draft: typeof state) => store.commit(draft);
  const service = new ConversationService(store, commit, { codex: adapter, opencode: adapter, 'claude-code': adapter, codebuddy: adapter });
  const send = (user: typeof owner, content: string, clientId: string) => store.run((draft) => conversationRoute('/api/conversation/send',
    { workspaceId: 'ws_demo', topicId: 'chat', runtime: 'codex', content, clientId }, user, draft, commit, service));
  const waitFor = async (condition: () => boolean) => {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      if (condition()) return;
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    assert.fail('Conversation did not reach expected state');
  };
  try {
    assert.equal((await send(viewer, 'Denied', 'v')).status, 403);
    assert.equal((await send({ ...owner, id: 'outsider' }, 'Denied', 'o')).status, 403);
    assert.equal((await send(owner, 'First question', 'a1')).status, 201);
    await waitFor(() => prompts.length === 1);
    assert.equal((await send(member, 'Next question', 'b1')).status, 201);
    assert.equal((await send(member, 'Next question', 'b1')).status, 201);
    assert.equal(store.snapshot().conversationRequests?.filter((item) => item.status === 'queued').length, 1);
    assert.equal(prompts.length, 1);
    release();
    await waitFor(() => store.snapshot().conversationRequests?.every((item) => item.status === 'succeeded') === true);
    assert.equal(maximum, 1);
    assert.deepEqual(store.snapshot().runs.map((run) => run.startedBy), ['a', 'b']);
    assert.equal(store.snapshot().messages?.length, 4);
    assert.ok(prompts[1]?.includes('FIRST_ANSWER'));
    assert.equal(prompts[0]?.includes('Next question'), false);
    assert.equal(store.snapshot().handoffs.length, 0);
    const restored = store.snapshot();
    assert.equal(recoverConversations(restored), false);
  } finally { release(); await service.shutdown(); }
});

test('a failed message commit cannot start a CLI or publish a message', async () => {
  const state = structuredClone(fixtureState);
  const user = { id: 'a', name: 'A', email: 'a@example.test', passwordHash: 'hash' };
  state.users.push(user);
  state.workspaceMembers.push({ id: 'a', userId: 'a', workspaceId: 'ws_demo', role: 'owner' });
  state.topics.push({ id: 'chat', projectId: 'project_demo', title: 'Shared', agentProfileId: 'agent_default', operatorUserId: 'a', observerUserIds: [] });
  let started = 0;
  const adapter: RuntimeAdapter = { name: 'codex', async start() { started += 1; throw new Error('Should never start'); } };
  const store = new StateStore(state, async () => { throw new Error('disk_failure'); });
  const commit = (draft: typeof state) => store.commit(draft);
  const service = new ConversationService(store, commit, { codex: adapter, opencode: adapter, 'claude-code': adapter, codebuddy: adapter });
  await assert.rejects(store.run((draft) => conversationRoute('/api/conversation/send', {
    workspaceId: 'ws_demo', topicId: 'chat', runtime: 'codex', content: 'Keep draft', clientId: 'retry',
  }, user, draft, commit, service)), /disk_failure/);
  assert.equal(store.snapshot().messages?.length ?? 0, 0);
  assert.equal(store.snapshot().conversationRequests?.length ?? 0, 0);
  assert.equal(started, 0);
});
