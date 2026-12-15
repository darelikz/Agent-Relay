import assert from 'node:assert/strict';
import { test } from 'node:test';
import { conversationOutput } from './conversationOutput';

test('assistant output excludes status and tool protocol and understands runtime text', () => {
  assert.equal(conversationOutput('codex', '{"type":"thread.started","thread_id":"private"}'), undefined);
  assert.equal(conversationOutput('codex', '{"type":"item.completed","item":{"type":"command_execution","text":"not an answer"}}'), undefined);
  assert.deepEqual(conversationOutput('codex', '{"type":"item.completed","item":{"type":"agent_message","text":"Answer"}}'), { text: 'Answer', mode: 'replace' });
  assert.deepEqual(conversationOutput('opencode', '{"type":"text","part":{"type":"text","text":"Answer"}}'), { text: 'Answer', mode: 'append' });
  assert.deepEqual(conversationOutput('claude-code', '{"type":"assistant","message":{"content":[{"type":"text","text":"Answer"}]}}'), { text: 'Answer', mode: 'replace' });
  assert.equal(conversationOutput('codebuddy', '{"type":"result","is_error":true,"result":"failed"}'), undefined);
  assert.equal(conversationOutput('codex', 'Unstructured diagnostic'), undefined);
});
