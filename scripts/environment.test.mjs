import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { loadProjectEnvironment } from './environment.mjs';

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

test('sample is a byte-identical non-secret alias of example', async () => {
  assert.equal(await readFile(new URL('../.env.sample', import.meta.url), 'utf8'),
    await readFile(new URL('../.env.example', import.meta.url), 'utf8'));
});
