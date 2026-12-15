import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { backupState, restoreState, validateState } from './state-backup.mjs';
test('backup restores exact state and refuses corrupt backups and active locks', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'relay-backup-'));
  const state = Object.fromEntries(['users','sessions','workspaces','workspaceMembers','projects','agents','topics','runs','events','artifacts','handoffs','memories'].map((key) => [key, []]));
  state.users.push({ id: 'owner', name: 'Owner', email: 'owner@example.com', passwordHash: 'salt:hash' });
  state.messages = [{ id: 'message', topicId: 'topic', requestId: 'request', role: 'user', content: 'Shared history', createdAt: '2026-12-14T00:00:00Z' }];
  state.conversationRequests = [{ id: 'request', topicId: 'topic', userId: 'owner', clientId: 'client', runtime: 'codex', status: 'queued', createdAt: '2026-12-14T00:00:00Z' }];
  const source = path.join(root, 'source.json');
  const target = path.join(root, 'target.json');
  const backup = path.join(root, 'backup.json');
  try {
    await writeFile(source, JSON.stringify(state));
    await backupState(source, backup);
    await restoreState(backup, target);
    assert.deepEqual(JSON.parse(await readFile(target, 'utf8')), state);
    await writeFile(`${target}.lock`, '123');
    await assert.rejects(restoreState(backup, target), /EEXIST/);
    await rm(`${target}.lock`);
    const corrupt = JSON.parse(await readFile(backup, 'utf8')); corrupt.state.users = [];
    await writeFile(backup, JSON.stringify(corrupt));
    await assert.rejects(restoreState(backup, target), /checksum/);
    assert.deepEqual(JSON.parse(await readFile(target, 'utf8')), state);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('state validation rejects records with missing required fields', () => {
  const state = Object.fromEntries(['users','sessions','workspaces','workspaceMembers','projects','agents','topics','runs','events','artifacts','handoffs','memories'].map((key) => [key, []]));
  state.users.push({ id: 'owner' });
  assert.throws(() => validateState(state), /users/);
  state.users = [];
  state.runs.push({ id: 'run', status: 'unknown' });
  assert.throws(() => validateState(state), /runs/);
});
