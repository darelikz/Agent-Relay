import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { IncomingMessage, type ServerResponse } from 'node:http';
import { Socket } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import type { User } from '@agent-relay/core';
import { initialState } from './state';

test('new instances have no pre-created users, teams, agents or task history', () => {
  for (const records of Object.values(initialState)) assert.deepEqual(records, []);
});

test('legacy demo flags cannot enable login bypass or automatic workspace membership', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'relay-no-demo-'));
  process.env.AGENT_RELAY_NO_START = '1';
  process.env.AGENT_RELAY_DEMO_SEED = '1';
  process.env.AGENT_RELAY_DEMO_MODE = '1';
  process.env.AGENT_RELAY_STATE_FILE = path.join(directory, 'state.json');
  const { dispatch } = await import('./index');
  const request = async (url: string, body: Record<string, unknown>, user: User | null = null, method = 'POST') => {
    const message = new IncomingMessage(new Socket());
    let status = 0;
    let payload = '';
    const headers = new Map<string, unknown>();
    const response = {
      writeHead(code: number) { status = code; },
      end(content: string) { payload = content; },
      setHeader(name: string, value: unknown) { headers.set(name, value); },
      getHeader(name: string) { return headers.get(name); },
    } as unknown as ServerResponse;
    await dispatch(message, method, url, body, user, response);
    return { status, body: JSON.parse(payload) };
  };
  try {
    assert.equal((await request('/api/demo/login', {})).status, 404);
    const owner = await request('/api/auth/register', { name: 'Owner', email: 'owner@example.test', password: 'NoDemoOwner123!' });
    assert.equal(owner.status, 201);
    assert.deepEqual((await request('/api/auth/me', {}, owner.body.user, 'GET')).body.workspaces, []);
    const workspace = await request('/api/workspace', { name: 'Real team' }, owner.body.user);
    assert.equal(workspace.status, 201);
    const member = await request('/api/auth/register', { name: 'Member', email: 'member@example.test', password: 'NoDemoMember123!' });
    assert.equal(member.status, 201);
    assert.deepEqual((await request('/api/auth/me', {}, member.body.user, 'GET')).body.workspaces, []);
    assert.equal((await request('/api/capability', { workspaceId: workspace.body.id, kind: 'skill', name: 'Real skill', description: 'No demo restrictions' }, owner.body.user)).status, 201);
  } finally { await rm(directory, { recursive: true, force: true }); }
});
