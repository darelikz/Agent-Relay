import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AttemptLimiter } from './rateLimit';

test('attempt limit expires and successful login clears only its address', () => {
  let now = 0;
  const limiter = new AttemptLimiter(2, 1000, () => now);
  limiter.record('first'); limiter.record('first');
  limiter.record('second'); limiter.record('second');
  assert.equal(limiter.limited('first'), true);
  limiter.clear('first');
  assert.equal(limiter.limited('first'), false);
  assert.equal(limiter.limited('second'), true);
  now = 1000;
  assert.equal(limiter.limited('second'), false);
  limiter.record('second');
  assert.equal(limiter.limited('second'), false);
});
