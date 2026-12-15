import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildCodeBuddyArgs, codebuddyAdapter, formatCodeBuddyLine } from './index';

test('codebuddy builds a non-interactive streaming command', () => {
  assert.deepEqual(
    buildCodeBuddyArgs({
      cwd: '/tmp/workspace',
      model: 'deepseek-v4.1-flash',
      prompt: 'Continue the task',
    }),
    [
      '-p',
      '--output-format',
      'stream-json',
      '--no-session-persistence',
      '--model',
      'deepseek-v4.1-flash',
      'Continue the task',
    ],
  );
});

test('codebuddy extracts assistant and result text', () => {
  assert.equal(
    formatCodeBuddyLine(
      '{"type":"assistant","message":{"content":[{"type":"text","text":"hello"}]}}',
    ),
    'hello',
  );
  assert.equal(formatCodeBuddyLine('{"type":"result","result":"done"}'), 'done');
  assert.equal(formatCodeBuddyLine('plain output'), 'plain output');
});

test('codebuddy adapter uses the shared runtime interface', () => {
  assert.equal(codebuddyAdapter.name, 'codebuddy');
  assert.equal(typeof codebuddyAdapter.start, 'function');
});
