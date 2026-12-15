import type { RuntimeAdapter, RuntimeStartInput } from '@agent-relay/core';
import { createSpawnAdapter } from '@agent-relay/runtime-shell';

const formatCodexLine = (line: string) => {
  try {
    const parsed = JSON.parse(line) as Record<string, unknown>;
    const type = typeof parsed.type === 'string' ? parsed.type : 'event';
    const item = (parsed.item ?? {}) as Record<string, unknown>;
    const message =
      typeof parsed.message === 'string'
        ? parsed.message
        : typeof parsed.delta === 'string'
          ? parsed.delta
          : typeof item.text === 'string'
            ? item.text
            : typeof item.delta === 'string'
              ? item.delta
              : line;
    return message === line ? line : `${type}: ${message}`;
  } catch {
    return line;
  }
};

const buildArgs = (input: RuntimeStartInput) => [
  'exec',
  '--json',
  '--ephemeral',
  '--skip-git-repo-check',
  ...(input.model && input.model !== 'default' ? ['-m', input.model] : []),
  ...(input.cwd ? ['-C', input.cwd] : []),
  input.prompt,
];

export const codexAdapter: RuntimeAdapter = createSpawnAdapter({
  name: 'codex',
  command: 'codex',
  buildArgs,
  formatLine: formatCodexLine,
  timeoutMs: 300_000,
});
