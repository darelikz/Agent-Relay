import assert from 'node:assert/strict';
import { test } from 'node:test';
import { includeSourcePath } from './source-package.mjs';
import { checkSource, copyPublicSource, listSourceFiles } from './source-package.mjs';
import { mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

test('public source excludes runtime data, credentials, caches and historical vendor materials', () => {
  for (const file of ['.data/state.json', '.acceptances/ui/result.json', '.env', '.env.local', 'apps/server/.env',
    'apps/server/private.pem', 'node_modules/x/index.js', '.pnpm-store/x', 'apps/web/dist/index.html',
    'tasks/execution.md', 'docs/code-map/team-pilot/vendor/mermaid.min.js', 'docs/antigravity/README.md',
    'docs/assets/old-demo.png', 'docs/RECOVERY.md', 'docs/SHARED_CONVERSATION_RECOVERY.md', 'scripts/capture-ui.mjs', 'package-lock.json', '.DS_Store', '.npmrc', 'apps/web/.npmrc', '.aws/config', '.ssh/id_ed25519']) {
    assert.equal(includeSourcePath(file), false, file);
  }
});

test('selected-source checker rejects missing public links and credential patterns without exposing values', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'relay-source-check-'));
  try {
    await writeFile(path.join(root, 'README.md'), '[Missing](missing.md)\n');
    await writeFile(path.join(root, 'config.json'), JSON.stringify({ key: `sk-${'x'.repeat(24)}` }));
    const result = await checkSource(root);
    assert.ok(result.issues.some((issue) => issue.includes('Unavailable public link')));
    assert.ok(result.issues.includes('Potential credential in config.json'));
    assert.ok(result.issues.every((issue) => !issue.includes('x'.repeat(24))));
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('copy preserves included files and refuses symlinks to prevent accidental external disclosure', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'relay-source-copy-'));
  const target = `${root}-copy`;
  try {
    await writeFile(path.join(root, 'README.md'), '# Example\n');
    await writeFile(path.join(root, '.env'), 'PRIVATE=value\n');
    const files = await copyPublicSource(root, target);
    assert.deepEqual(files, ['README.md']);
    assert.equal(await readFile(path.join(target, 'README.md'), 'utf8'), '# Example\n');
    await symlink(path.join(root, '.env'), path.join(root, 'secret.txt'));
    await assert.rejects(listSourceFiles(root), /refuses symlink/);
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(target, { recursive: true, force: true });
  }
});

test('public source keeps implementation, fixtures, one lockfile, docs, license and selected media', () => {
  for (const file of ['package.json', 'pnpm-lock.yaml', 'LICENSE', '.env.example', '.gitignore',
    '.github/workflows/verify.yml', 'apps/web/src/App.tsx', 'apps/server/src/index.ts',
    'scripts/fixtures/fake-codex.cjs', 'docs/QUICKSTART.md', 'docs/media/shared-chat.png',
    'docs/ARCHITECTURE.md', 'docs/AGENTSCOPE_EVALUATION.md',
    'docs/media/architecture.png', 'docs/media/architecture.svg',
    'docs/media/shared-conversation-flow.png', 'docs/media/shared-conversation-flow.svg',
    'docs/media/team-memory-flow.png', 'docs/media/team-memory-flow.svg']) {
    assert.equal(includeSourcePath(file), true, file);
  }
});

test('public source includes only example as an environment template', () => {
  assert.equal(includeSourcePath('.env.example'), true);
  for (const file of ['.env', '.env.sample', '.env.samlpe', '.env.local', '.env.production']) {
    assert.equal(includeSourcePath(file), false, file);
  }
});
