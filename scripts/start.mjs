import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { loadProjectEnvironment } from './environment.mjs';
const root = path.resolve(import.meta.dirname, '..');
loadProjectEnvironment(root);
const require = createRequire(path.join(root, 'package.json'));
const child = spawn(process.execPath, ['--import', require.resolve('tsx'), 'src/index.ts'], {
  cwd: path.join(root, 'apps/server'), stdio: 'inherit',
  env: { ...process.env, AGENT_RELAY_WEB_DIR: path.join(root, 'apps/web/dist') },
});
process.once('SIGINT', () => child.kill('SIGINT'));
process.once('SIGTERM', () => child.kill('SIGTERM'));
child.once('error', (error) => { console.error(error.message); process.exitCode = 1; });
child.once('exit', (code) => { process.exitCode = code ?? 1; });
