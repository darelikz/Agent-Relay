import assert from 'node:assert/strict';
import { test } from 'node:test';
import { StateStore } from './stateCommit';

test('state commits serialize mutations and publish only saved snapshots', async () => {
  const saved: number[] = [];
  const published: number[] = [];
  const store = new StateStore({ count: 0 }, async (state) => {
    await new Promise((resolve) => setTimeout(resolve, 5));
    saved.push(state.count);
  }, (state) => published.push(state.count));
  await Promise.all(Array.from({ length: 15 }, () => store.run(async (draft) => {
    draft.count += 1;
    await store.commit(draft);
  })));
  assert.equal(store.snapshot().count, 15);
  assert.deepEqual(saved, Array.from({ length: 15 }, (_, index) => index + 1));
  assert.deepEqual(published, saved);
});

test('write failure rolls back memory and allows the next transaction', async () => {
  let fail = true;
  let notifications = 0;
  const store = new StateStore({ count: 0 }, async () => {
    if (fail) throw new Error('disk_failure');
  }, () => { notifications += 1; });
  await assert.rejects(store.run(async (draft) => {
    draft.count = 10;
    await store.commit(draft);
  }), /disk_failure/);
  assert.equal(store.snapshot().count, 0);
  assert.equal(notifications, 0);
  fail = false;
  await store.run(async (draft) => { draft.count += 1; await store.commit(draft); });
  assert.equal(store.snapshot().count, 1);
  assert.equal(notifications, 1);
});
