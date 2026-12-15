import type { RuntimeName } from '@agent-relay/core';

interface Output { text: string; mode: 'append' | 'replace' }
const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const contentText = (value: unknown): string => {
  if (typeof value === 'string') return value;
  if (!Array.isArray(value)) return '';
  return value.flatMap((part) => record(part) && typeof part.text === 'string' ? [part.text] : []).join('\n');
};

// Protocol/status/tool events remain in the log; only assistant text enters the conversation.
export function conversationOutput(runtime: RuntimeName, raw: string): Output | undefined {
  let value: unknown;
  try { value = JSON.parse(raw); } catch { return; }
  if (!record(value)) return;
  if (runtime === 'codex') {
    const item = record(value.item) ? value.item : undefined;
    if (item && ['agent_message', 'message'].includes(String(item.type)) && typeof item.text === 'string') {
      return { text: item.text, mode: 'replace' };
    }
    if (item && value.type === 'item' && typeof item.text === 'string') return { text: item.text, mode: 'append' };
  } else if (runtime === 'opencode') {
    const part = record(value.part) ? value.part : undefined;
    if (value.type === 'text' && part?.type === 'text' && typeof part.text === 'string') return { text: part.text, mode: 'append' };
    const text = contentText(value.parts);
    if (text) return { text, mode: 'append' };
    if (typeof value.text === 'string') return { text: value.text, mode: 'append' };
  } else {
    const message = record(value.message) ? value.message : undefined;
    if (value.type === 'assistant' && message) {
      const text = contentText(message.content);
      if (text) return { text, mode: 'replace' };
    }
    if (value.type === 'result' && value.is_error !== true && typeof value.result === 'string') {
      return { text: value.result, mode: 'replace' };
    }
    const event = record(value.event) ? value.event : undefined;
    const delta = event && record(event.delta) ? event.delta : undefined;
    if (event?.type === 'content_block_delta' && delta?.type === 'text_delta' && typeof delta.text === 'string') {
      return { text: delta.text, mode: 'append' };
    }
  }
}
