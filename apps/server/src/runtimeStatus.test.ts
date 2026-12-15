import assert from 'node:assert/strict';
import { test } from 'node:test';
import { probeRuntime, runtimeDirectory } from './runtimeStatus';

test('runtime probe distinguishes installed and missing executables', async () => {
  assert.equal((await probeRuntime(process.execPath)).available, true);
  assert.equal((await probeRuntime('/missing/relay-runtime')).available, false);
});

test('runtime directory rejects relative or missing configuration', async () => {
  const previous = process.env.AGENT_RELAY_RUNTIME_CWD;
  try {
    process.env.AGENT_RELAY_RUNTIME_CWD = 'relative';
    await assert.rejects(runtimeDirectory(), /invalid_runtime_directory/);
    process.env.AGENT_RELAY_RUNTIME_CWD = '/missing/relay-workspace';
    await assert.rejects(runtimeDirectory(), /ENOENT/);
  } finally {
    if (previous === undefined) delete process.env.AGENT_RELAY_RUNTIME_CWD;
    else process.env.AGENT_RELAY_RUNTIME_CWD = previous;
  }
});
