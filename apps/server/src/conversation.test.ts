import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fixtureState } from './fixtures/state';
import { appendConversationRequest, buildConversationHistory, completeConversationRequest, beginConversationRequest, recoverConversations } from './conversation';

const makeState = () => {
  const state = structuredClone(fixtureState);
  state.topics.push({ id: 'chat', projectId: 'project_demo', title: 'Shared chat', agentProfileId: 'agent_default',
    operatorUserId: 'a', observerUserIds: ['b'] });
  state.workspaceMembers.push({ id: 'a', userId: 'a', workspaceId: 'ws_demo', role: 'owner' },
    { id: 'b', userId: 'b', workspaceId: 'ws_demo', role: 'member' });
  return state;
};

test('conversation preserves authors, original content, and idempotent requests', () => {
  const state = makeState();
  const input = { topicId: 'chat', userId: 'b', clientId: 'send-1', content: '  My question\n', runtime: 'codex' as const };
  const request = appendConversationRequest(state, input);
  assert.equal(request.userId, 'b');
  assert.equal(state.messages?.[0]?.content, input.content);
  assert.equal(appendConversationRequest(state, input).id, request.id);
  assert.equal(state.messages?.length, 2);
  assert.throws(() => appendConversationRequest(state, { ...input, content: 'Different question' }), /request_conflict/);
});

test('completed conversation enters next context, future queued messages do not', () => {
  const state = makeState();
  const first = appendConversationRequest(state, { topicId: 'chat', userId: 'a', clientId: 'a1', content: 'Remember ALPHA', runtime: 'codex' });
  const run = beginConversationRequest(state, first.id)!;
  completeConversationRequest(state, first.id, 'succeeded', 'ALPHA is the prior answer');
  const next = appendConversationRequest(state, { topicId: 'chat', userId: 'b', clientId: 'b1', content: 'Continue', runtime: 'codex' });
  appendConversationRequest(state, { topicId: 'chat', userId: 'a', clientId: 'a2', content: 'FUTURE_SECRET', runtime: 'codex' });
  const history = buildConversationHistory(state, next.id);
  assert.ok(history.text.includes('ALPHA is the prior answer'));
  assert.ok(history.text.includes('Remember ALPHA'));
  assert.equal(history.text.includes('FUTURE_SECRET'), false);
  assert.equal(history.text.includes('Continue'), false);
  assert.equal(run.startedBy, 'a');
  assert.equal(state.runs[0]?.status, 'succeeded');
});

test('starting a queued request rechecks authors membership, not the old operator', () => {
  const state = makeState();
  const request = appendConversationRequest(state, { topicId: 'chat', userId: 'b', clientId: 'b', content: 'B asks', runtime: 'codex' });
  assert.equal(beginConversationRequest(state, request.id)?.startedBy, 'b');
  completeConversationRequest(state, request.id, 'succeeded', 'Done');
  const revoked = appendConversationRequest(state, { topicId: 'chat', userId: 'b', clientId: 'revoked', content: 'Never run', runtime: 'codex' });
  state.workspaceMembers = state.workspaceMembers.filter((member) => member.userId !== 'b');
  assert.equal(beginConversationRequest(state, revoked.id), undefined);
  assert.equal(revoked.status, 'failed');
  assert.equal(state.runs.length, 1);
});

test('history is bounded and explicitly reports truncation', () => {
  const state = makeState();
  for (let index = 0; index < 12; index += 1) {
    const request = appendConversationRequest(state, { topicId: 'chat', userId: 'a', clientId: String(index), content: 'x'.repeat(3000), runtime: 'codex' });
    beginConversationRequest(state, request.id);
    completeConversationRequest(state, request.id, 'succeeded', 'y'.repeat(3000));
  }
  const next = appendConversationRequest(state, { topicId: 'chat', userId: 'b', clientId: 'next', content: 'Next', runtime: 'codex' });
  const history = buildConversationHistory(state, next.id);
  assert.ok(history.text.length <= 24000);
  assert.equal(history.truncated, true);
  const roles = history.text.split('\n').map((line) => JSON.parse(line).role);
  assert.equal(roles[0], 'user');
  assert.equal(roles.at(-1), 'assistant');
  assert.equal(roles.filter((role) => role === 'user').length, roles.filter((role) => role === 'assistant').length);
});

test('restart pauses interrupted requests but not a conversation with only historical failures', () => {
  const state = makeState();
  const failed = appendConversationRequest(state, { topicId: 'chat', userId: 'a', clientId: 'old', content: 'Old error', runtime: 'codex' });
  beginConversationRequest(state, failed.id);
  completeConversationRequest(state, failed.id, 'failed', undefined, 'Old failure');
  assert.equal(recoverConversations(state), false);
  assert.equal(state.topics[0]?.conversationPaused, undefined);
  const active = appendConversationRequest(state, { topicId: 'chat', userId: 'b', clientId: 'new', content: 'Interrupted', runtime: 'codex' });
  beginConversationRequest(state, active.id);
  assert.equal(recoverConversations(state), true);
  assert.equal(active.status, 'failed');
  assert.equal(state.topics[0]?.conversationPaused, true);
  assert.equal(recoverConversations(state), false);
});
