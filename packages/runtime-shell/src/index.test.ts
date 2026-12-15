import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSpawnAdapter } from './index';

test('runtime shell kills a process that exceeds its timeout', async () => {
  const adapter = createSpawnAdapter({
    name: 'codex',
    command: process.execPath,
    buildArgs: () => ['-e', 'setTimeout(() => {}, 100)'],
    formatLine: (line) => line,
    timeoutMs: 20,
  });

  const handle = await adapter.start({ prompt: 'timeout' });
  const events = [];
  for await (const event of handle.stream()) {
    events.push(event);
  }

  const log = events.find((event) => event.type === 'log');
  const completed = events.find((event) => event.type === 'completed');
  assert.equal(log?.message, '[codex] runtime timeout after 20ms');
  assert.equal(completed?.exitCode, null);
});

test('missing CLI completes the event stream', { timeout: 3000 }, async () => {
  const adapter = createSpawnAdapter({ name: 'codex', command: '/missing/agent-relay-cli',
    buildArgs: () => [], formatLine: (line) => line });
  const handle = await adapter.start({ prompt: 'missing' });
  const events = [];
  for await (const event of handle.stream()) events.push(event);
  assert.ok(events.some((event) => event.type === 'completed'));
});

test('stop forces a process that ignores SIGTERM to exit', { timeout: 5000 }, async () => {
  const adapter = createSpawnAdapter({ name: 'codex', command: process.execPath,
    buildArgs: () => ['-e', "process.on('SIGTERM', () => {}); console.log('ready'); setInterval(() => {}, 1000)"],
    formatLine: (line) => line, stopGraceMs: 50 });
  const handle = await adapter.start({ prompt: 'slow' });
  for await (const event of handle.stream()) {
    if (event.type === 'log') await handle.stop();
  }
});
