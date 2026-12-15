import assert from 'node:assert/strict';
import { test } from 'node:test';
import { initialState, startRun, finishRun, recoverInterruptedRuns } from './state';

test('run finalization is idempotent and generates one artifact for failures', () => {
  const state = structuredClone(initialState);
  const run = startRun(state, { topicId: 'topic', runtime: 'codex', startedBy: 'owner' });
  finishRun(state, run.id, 'failed', 'CLI missing');
  finishRun(state, run.id, 'succeeded', 'late completion');
  assert.equal(run.status, 'failed');
  assert.ok(run.finishedAt);
  assert.equal(state.artifacts.length, 1);
  assert.equal(state.events.filter((event) => event.type === 'run_completed').length, 1);
});

test('recovery closes only interrupted runs once without repeating execution', () => {
  const state = structuredClone(initialState);
  const run = startRun(state, { topicId: 'topic', runtime: 'codex', startedBy: 'owner' });
  assert.equal(recoverInterruptedRuns(state), 1);
  assert.equal(recoverInterruptedRuns(state), 0);
  assert.equal(run.status, 'failed');
  assert.equal(state.artifacts.length, 1);
});
