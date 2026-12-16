import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { loadProjectEnvironment } from './environment.mjs';
import { parseEnv } from 'node:util';

test('root .env loads with shell variables taking precedence and a missing file allowed', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'relay-env-'));
  try {
    loadProjectEnvironment(directory);
    await writeFile(path.join(directory, '.env'), 'RELAY_TEST_VALUE=from-file\nRELAY_TEST_EXISTING=file\n');
    const child = spawnSync(process.execPath, ['--input-type=module', '-e',
      `import {loadProjectEnvironment} from ${JSON.stringify(new URL('./environment.mjs', import.meta.url).href)};
       loadProjectEnvironment(${JSON.stringify(directory)});
       console.log(JSON.stringify([process.env.RELAY_TEST_VALUE,process.env.RELAY_TEST_EXISTING]));`],
      { env: { ...process.env, RELAY_TEST_EXISTING: 'shell' }, encoding: 'utf8' });
    assert.equal(child.status, 0, child.stderr);
    assert.deepEqual(JSON.parse(child.stdout), ['from-file', 'shell']);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('example is the only environment template and retains application defaults', async () => {
  const files = await readdir(new URL('../', import.meta.url));
  assert.deepEqual(files.filter((file) => /^\.env\.(example|sample|samlpe)$/.test(file)), ['.env.example']);
  const values = parseEnv(await readFile(new URL('../.env.example', import.meta.url), 'utf8'));
  assert.equal(values.PORT, '3011');
  assert.equal(values.HOST, '127.0.0.1');
  assert.equal(values.AGENT_RELAY_WEB_PORT, '5173');
  assert.equal(values.AGENT_RELAY_STATE_FILE, '.data/state.json');
});
