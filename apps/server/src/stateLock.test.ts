import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { lockStateFile } from './stateLock';

test('an active state lock reports its file and owner without removing the lock', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'relay-lock-'));
  const file = path.join(directory, 'state.json');
  const unlock = await lockStateFile(file);
  try {
    await assert.rejects(lockStateFile(file), (error: Error) => {
      assert.ok(error.message.includes('state_file_locked'));
      assert.ok(error.message.includes(file));
      assert.ok(error.message.includes(`PID ${process.pid}`));
      return true;
    });
    assert.equal(await readFile(`${file}.lock`, 'utf8'), String(process.pid));
  } finally {
    await unlock();
    await rm(directory, { recursive: true, force: true });
  }
});

test('a lock from an exited process is recovered and released', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'relay-lock-'));
  const file = path.join(directory, 'state.json');
  try {
    const child = spawn(process.execPath, ['-e', 'process.exit(0)']);
    await new Promise<void>((resolve, reject) => {
      child.once('error', reject);
      child.once('exit', () => resolve());
    });
    await writeFile(`${file}.lock`, String(child.pid));
    const unlock = await lockStateFile(file);
    try { assert.equal(await readFile(`${file}.lock`, 'utf8'), String(process.pid)); }
    finally { await unlock(); }
    await assert.rejects(readFile(`${file}.lock`), { code: 'ENOENT' });
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('an unreadable owner value is not treated as permission to remove a lock', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'relay-lock-'));
  const file = path.join(directory, 'state.json');
  try {
    await writeFile(`${file}.lock`, 'not-a-pid');
    await assert.rejects(lockStateFile(file), /state_file_locked/);
    assert.equal(await readFile(`${file}.lock`, 'utf8'), 'not-a-pid');
  } finally { await rm(directory, { recursive: true, force: true }); }
});
