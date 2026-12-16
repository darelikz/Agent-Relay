import assert from 'node:assert/strict';
import { test } from 'node:test';
import { includeSourcePath } from './source-package.mjs';
import { checkSource, copyPublicSource, listSourceFiles } from './source-package.mjs';
import { mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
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
    'docs/media/team-memory-flow.png', 'docs/media/team-memory-flow.svg', 'docs/README.md']) {
    assert.equal(includeSourcePath(file), true, file);
  }
});

test('public source includes only example as an environment template', () => {
  assert.equal(includeSourcePath('.env.example'), true);
  for (const file of ['.env', '.env.sample', '.env.samlpe', '.env.local', '.env.production']) {
    assert.equal(includeSourcePath(file), false, file);
  }
});

test('public source excludes redundant blog copies but keeps architecture assets', () => {
  for (const file of ['docs/blog', 'docs/blog/agent-relay-csdn.md', 'docs/blog/preview.html']) {
    assert.equal(includeSourcePath(file), false, file);
  }
  assert.equal(includeSourcePath('docs/media/architecture.png'), true);
  assert.equal(includeSourcePath('docs/media/shared-conversation-flow.png'), true);
  assert.equal(includeSourcePath('docs/media/team-memory-flow.png'), true);
});

test('readmes and docs retain all three diagrams and the published blog without local blog copies', async () => {
  const root = new URL('../', import.meta.url);
  assert.ok(!(await readdir(new URL('docs/', root))).includes('blog'));
  for (const file of ['README.md', 'README.zh-CN.md', 'docs/README.md', 'docs/ARCHITECTURE.md']) {
    const content = await readFile(new URL(file, root), 'utf8');
    for (const image of ['architecture.png', 'shared-conversation-flow.png', 'team-memory-flow.png']) {
      assert.ok(content.includes(`media/${image}`), `${file} must embed ${image}`);
      assert.ok((await readFile(new URL(`docs/media/${image}`, root))).length > 0);
    }
    assert.ok(!/\]\([^)]*blog\//.test(content), `${file} must not link to removed blog copies`);
    if (file !== 'docs/ARCHITECTURE.md') {
      assert.ok(content.includes('https://blog.csdn.net/dare_kz/article/details/172501320'));
    }
  }
});
