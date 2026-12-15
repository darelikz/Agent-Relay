import type { RuntimeAdapter, RuntimeStartInput } from '@agent-relay/core';
import { createSpawnAdapter } from '@agent-relay/runtime-shell';

const formatClaudeLine = (line: string) => {
  try {
    const parsed = JSON.parse(line) as Record<string, unknown>;
    const type = typeof parsed.type === 'string' ? parsed.type : 'event';
    const subtype = typeof parsed.subtype === 'string' ? `.${parsed.subtype}` : '';
    const message =
      typeof parsed.message === 'string'
        ? parsed.message
        : typeof parsed.result === 'string'
          ? parsed.result
          : typeof parsed.text === 'string'
            ? parsed.text
            : line;
    return message === line ? line : `${type}${subtype}: ${message}`;
  } catch {
    return line;
  }
};

const buildArgs = (input: RuntimeStartInput) => [
  '-p',
  '--verbose',
  '--output-format',
  'stream-json',
  '--no-session-persistence',
  ...(input.model && input.model !== 'default' ? ['--model', input.model] : []),
  input.prompt,
];

export const claudeCodeAdapter: RuntimeAdapter = createSpawnAdapter({
  name: 'claude-code',
  command: 'claude',
  buildArgs,
  formatLine: formatClaudeLine,
  timeoutMs: 300_000,
});
