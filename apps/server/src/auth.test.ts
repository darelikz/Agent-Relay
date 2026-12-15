import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AgentRelayState, User } from '@agent-relay/core';
import {
  clearSessionCookie,
  createSessionRecord,
  createSessionToken,
  getSessionUser,
  hashPassword,
  parseCookies,
  sanitizeUser,
  serializeSessionCookie,
  verifyPassword,
} from './auth';

const makeState = (user: User): AgentRelayState => ({
  users: [user],
  sessions: [],
  workspaces: [],
  workspaceMembers: [],
  workspaceInvites: [],
  projects: [],
  capabilities: [],
  agents: [],
  topics: [],
  runs: [],
  events: [],
  artifacts: [],
  handoffs: [],
  memories: [],
  mcpToolCalls: [],
});

test('passwords are hashed and verified safely', async () => {
  const password = 'correct horse battery staple';
  const stored = await hashPassword(password);

  assert.notEqual(stored, password);
  assert.equal(await verifyPassword(password, stored), true);
  assert.equal(await verifyPassword('wrong password', stored), false);
  assert.equal(await verifyPassword(password, 'invalid-hash'), false);
});

test('valid session token resolves its user', () => {
  const user: User = {
    id: 'user_a',
    name: 'A',
    email: 'a@example.com',
    passwordHash: 'not-a-real-hash',
  };
  const state = makeState(user);
  const token = createSessionToken();
  const session = createSessionRecord(user.id, token);
  state.sessions.push(session);

  assert.equal(getSessionUser(state, token)?.id, user.id);
  assert.equal(getSessionUser(state, createSessionToken()), null);
  assert.equal(getSessionUser(state, undefined), null);
});

test('expired session is rejected', () => {
  const user: User = {
    id: 'user_a',
    name: 'A',
    email: 'a@example.com',
    passwordHash: 'not-a-real-hash',
  };
  const token = createSessionToken();
  const session = createSessionRecord(user.id, token);
  session.expiresAt = new Date(Date.now() - 1).toISOString();
  const state = makeState(user);
  state.sessions.push(session);

  assert.equal(getSessionUser(state, token), null);
});

test('session cookies use bounded and hidden attributes', () => {
  const token = createSessionToken();
  const cookie = serializeSessionCookie(token, true);

  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /Max-Age=604800/);
  assert.equal(clearSessionCookie(), 'agent_relay_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
});

test('public users never expose password hashes', () => {
  const publicUser = sanitizeUser({
    id: 'user_a',
    name: 'A',
    email: 'a@example.com',
    passwordHash: 'secret',
  });

  assert.deepEqual(publicUser, { id: 'user_a', name: 'A', email: 'a@example.com' });
});

test('cookie parsing tolerates malformed encoded values', () => {
  const cookies = parseCookies('agent_relay_session=abc%ZZ; other=value');

  assert.equal(cookies.agent_relay_session, 'abc%ZZ');
  assert.equal(cookies.other, 'value');
});
