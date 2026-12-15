import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { loadProjectEnvironment } from './environment.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
loadProjectEnvironment(root);
const serverDirectory = path.join(root, 'apps', 'server');
const webDirectory = path.join(root, 'apps', 'web');
const serverRequire = createRequire(path.join(serverDirectory, 'package.json'));
const webRequire = createRequire(path.join(webDirectory, 'package.json'));
const tsxLoader = serverRequire.resolve('tsx');
const viteCli = path.join(path.dirname(webRequire.resolve('vite/package.json')), 'bin', 'vite.js');
const localBin = path.join(root, 'node_modules', '.bin');
const serverBin = path.join(serverDirectory, 'node_modules', '.bin');
const webBin = path.join(webDirectory, 'node_modules', '.bin');
const pathValue = [webBin, serverBin, localBin, process.env.PATH ?? ''].join(
  path.delimiter,
);
const env = { ...process.env, PATH: pathValue };

const children = [
  spawn(process.execPath, ['--import', tsxLoader, 'src/index.ts'], {
    cwd: serverDirectory,
    env,
    stdio: 'inherit',
  }),
  spawn(process.execPath, [viteCli, '--strictPort', ...(process.env.AGENT_RELAY_WEB_PORT ? ['--port', process.env.AGENT_RELAY_WEB_PORT] : [])], {
    cwd: webDirectory,
    env,
    stdio: 'inherit',
  }),
];

let stopping = false;
const stop = (exitCode = 0) => {
  if (stopping) return;
  stopping = true;
  process.exitCode = exitCode;
  for (const child of children) {
    if (!child.killed) child.kill('SIGTERM');
  }
};

process.on('SIGINT', () => stop(130));
process.on('SIGTERM', () => stop(143));

for (const child of children) {
  child.on('error', (error) => {
    console.error(`[agent-relay] Failed to start development service: ${error.message}`);
    stop(1);
  });
  child.on('exit', (code, signal) => {
    stop(code ?? (signal ? 1 : 0));
  });
}
