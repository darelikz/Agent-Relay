import type { RuntimeAdapter, RuntimeStartInput } from '@agent-relay/core';
import { createSpawnAdapter } from '@agent-relay/runtime-shell';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const textFromContent = (value: unknown): string | null => {
  if (typeof value === 'string') return value.trim() ? value : null;
  if (!Array.isArray(value)) return null;
  const text = value
    .map((part) => {
      if (typeof part === 'string') return part;
      if (!isRecord(part) || typeof part.text !== 'string') return '';
      return part.text;
    })
    .filter(Boolean)
    .join('\n');
  return text || null;
};

export const formatCodeBuddyLine = (line: string): string => {
  try {
    const parsed = JSON.parse(line) as unknown;
    if (!isRecord(parsed)) return line;

    if (typeof parsed.result === 'string' && parsed.result.trim()) {
      return parsed.result;
    }

    if (isRecord(parsed.message)) {
      const text = textFromContent(parsed.message.content);
      if (text) return text;
    }

    if (typeof parsed.text === 'string' && parsed.text.trim()) {
      return parsed.text;
    }

    if (typeof parsed.type === 'string') {
      const subtype = typeof parsed.subtype === 'string' ? `.${parsed.subtype}` : '';
      return `${parsed.type}${subtype}: ${line}`;
    }
    return line;
  } catch {
    return line;
  }
};

export const buildCodeBuddyArgs = (input: RuntimeStartInput): string[] => [
  '-p',
  '--output-format',
  'stream-json',
  '--no-session-persistence',
  ...(input.model && input.model !== 'default' ? ['--model', input.model] : []),
  input.prompt,
];

export const codebuddyAdapter: RuntimeAdapter = createSpawnAdapter({
  name: 'codebuddy',
  command: 'codebuddy',
  buildArgs: buildCodeBuddyArgs,
  formatLine: formatCodeBuddyLine,
  timeoutMs: 300_000,
});

