import type { RuntimeAdapter, RuntimeStartInput } from '@agent-relay/core';
import { createSpawnAdapter } from '@agent-relay/runtime-shell';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const textFromParts = (value: unknown): string | null => {
  if (!Array.isArray(value)) return null;
  const text = value
    .map((part) => {
      if (!isRecord(part) || typeof part.text !== 'string') return '';
      return part.text;
    })
    .filter(Boolean)
    .join('\n');
  return text || null;
};

export const formatOpenCodeLine = (line: string): string => {
  try {
    const parsed = JSON.parse(line) as unknown;
    if (!isRecord(parsed)) return line;

    const candidates = [parsed.text, parsed.output, parsed.result, parsed.message, parsed.content];
    for (const candidate of candidates) {
      if (typeof candidate === 'string' && candidate.trim()) return candidate;
    }

    if (Array.isArray(parsed.parts)) {
      const text = textFromParts(parsed.parts);
      if (text) return text;
    }

    if (typeof parsed.type === 'string') return `${parsed.type}: ${line}`;
    return line;
  } catch {
    return line;
  }
};

export const buildOpenCodeArgs = (input: RuntimeStartInput): string[] => [
  'run',
  '--format',
  'json',
  ...(input.model && input.model !== 'default' ? ['--model', input.model] : []),
  input.prompt,
];

export const opencodeAdapter: RuntimeAdapter = createSpawnAdapter({
  name: 'opencode',
  command: 'opencode',
  buildArgs: buildOpenCodeArgs,
  formatLine: formatOpenCodeLine,
  timeoutMs: 300_000,
});

