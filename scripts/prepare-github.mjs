import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { checkSource, copyPublicSource, writeSourceManifest } from './source-package.mjs';

const root = path.resolve(import.meta.dirname, '..');
const audit = await checkSource(root);
assert.deepEqual(audit.issues, [], 'Fix public source findings before packaging');
if (process.argv.includes('--check')) {
  console.log(`[github-source] PASS ${audit.files.length} selected files; private state and historical vendor assets excluded`);
} else {
  const output = path.join(root, '.release', new Date().toISOString().replace(/[:.]/g, '-'));
  await mkdir(output, { recursive: true });
  await copyPublicSource(root, path.join(output, 'Agent-Relay'));
  await writeSourceManifest(root, path.join(output, 'manifest.json'));
  const tar = spawnSync('tar', ['-czf', path.join(output, 'agent-relay-source.tar.gz'), '-C', output, 'Agent-Relay'], { encoding: 'utf8' });
  assert.equal(tar.status, 0, tar.stderr);
  console.log('[github-source] PASS', output);
}
