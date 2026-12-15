import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildOpenCodeArgs, formatOpenCodeLine, opencodeAdapter } from './index';

test('opencode builds a non-interactive JSON command', () => {
  assert.deepEqual(
    buildOpenCodeArgs({
      cwd: '/tmp/workspace',
      model: 'provider/model',
      prompt: 'Continue the task',
    }),
    ['run', '--format', 'json', '--model', 'provider/model', 'Continue the task'],
  );
});

test('opencode extracts readable text from JSON output', () => {
  assert.equal(formatOpenCodeLine('{"parts":[{"type":"text","text":"hello"}]}'), 'hello');
  assert.equal(formatOpenCodeLine('{"type":"session.created"}'), 'session.created: {"type":"session.created"}');
  assert.equal(formatOpenCodeLine('plain output'), 'plain output');
});

test('opencode adapter uses the shared runtime interface', () => {
  assert.equal(opencodeAdapter.name, 'opencode');
  assert.equal(typeof opencodeAdapter.start, 'function');
});
