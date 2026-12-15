import assert from 'node:assert/strict';
import { test } from 'node:test';
import { publishStateUpdate, subscribeStateUpdates } from './eventBus';

test('state update listeners can subscribe and unsubscribe', () => {
  let calls = 0;
  const unsubscribe = subscribeStateUpdates(() => {
    calls += 1;
  });

  publishStateUpdate();
  assert.equal(calls, 1);

  unsubscribe();
  publishStateUpdate();
  assert.equal(calls, 1);
});

test('workspace-scoped listeners receive only matching notifications', () => {
  let calls = 0;
  const unsubscribe = subscribeStateUpdates(() => { calls += 1; }, 'workspace-a');
  publishStateUpdate('workspace-b');
  assert.equal(calls, 0);
  publishStateUpdate('workspace-a');
  assert.equal(calls, 1);
  unsubscribe();
  publishStateUpdate('workspace-a');
  assert.equal(calls, 1);
});
