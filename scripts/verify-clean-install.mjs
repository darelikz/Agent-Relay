import assert from 'node:assert/strict';
import { mkdtemp, writeFile, mkdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { copyPublicSource } from './source-package.mjs';
const source = path.resolve(import.meta.dirname, '..');
const output = path.join(source, '.acceptances/clean-install', new Date().toISOString().replace(/[:.]/g, '-'));
const checkout = await mkdtemp(path.join(os.tmpdir(), 'relay-clean-'));
await mkdir(output, { recursive: true });
await copyPublicSource(source, path.join(checkout, 'source'));
const execute = (args, name) => new Promise((resolve, reject) => {
  const child = spawn('pnpm', args, { cwd: path.join(checkout, 'source'), stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk) => { log += chunk; });
  child.on('error', reject);
  child.on('close', async (code) => {
    await writeFile(path.join(output, `${name}.log`), log);
    if (code === 0) resolve(); else reject(new Error(`${name}: ${code}; see ${output}`));
  });
});
try {
  await execute(['install', '--frozen-lockfile', '--store-dir', path.join(checkout, 'store'), '--registry=https://registry.npmjs.org'], 'install');
  await execute(['test'], 'tests');
  await execute(['test:tooling'], 'tooling');
  await execute(['typecheck'], 'types');
  await execute(['build'], 'build');
  await execute(['verify:deployment'], 'deployment');
  assert.ok(checkout);
  await writeFile(path.join(output, 'result.json'), JSON.stringify({ status: 'passed', checkout, checks: ['public source selection', 'online install in empty local store', 'frozen lockfile', 'tests and types', 'production build', 'static server and recovery'] }, null, 2));
  console.log('[clean-install] PASS', output);
} catch (error) {
  await writeFile(path.join(output, 'result.json'), JSON.stringify({ status: 'failed', checkout, error: String(error) }, null, 2));
  throw error;
}
