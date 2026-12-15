import { execFile } from 'node:child_process';
import { access, realpath } from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { RuntimeName } from '@agent-relay/core';

export const runtimeCommands: Record<RuntimeName, string> = {
  codex: 'codex', opencode: 'opencode', 'claude-code': 'claude', codebuddy: 'codebuddy',
};

export function probeRuntime(command: string, timeout = 3000): Promise<{ available: boolean; version: string }> {
  return new Promise((resolve) => execFile(command, ['--version'], { timeout, maxBuffer: 4096 }, (error, stdout) => {
    resolve({ available: !error, version: error ? 'Unavailable or version probe failed' : stdout.trim().slice(0, 300) });
  }));
}

export async function runtimeDirectory(): Promise<string> {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)),
    process.env.AGENT_RELAY_BUNDLED === '1' ? '..' : '../../..');
  const configured = process.env.AGENT_RELAY_RUNTIME_CWD ?? root;
  if (!path.isAbsolute(configured)) throw new Error('invalid_runtime_directory');
  const directory = await realpath(configured);
  await access(directory, constants.R_OK | constants.X_OK);
  return directory;
}

export async function runtimeStatuses() {
  return Promise.all(Object.entries(runtimeCommands).map(async ([name, command]) => ({ name, ...await probeRuntime(command) })));
}
