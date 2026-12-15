import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { IncomingMessage, type ServerResponse } from 'node:http';
import { Socket } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import type { User } from '@agent-relay/core';

test('handoff API creates and transfers control only within its workspace', async () => {
  const verificationRoot = await mkdtemp(path.join(tmpdir(), 'agent-relay-handoff-'));
  process.env.AGENT_RELAY_NO_START = '1';
  process.env.AGENT_RELAY_STATE_FILE = path.join(verificationRoot, 'state.json');
  const { dispatch } = await import('./index');

  const request = async (
    pathname: string,
    body: Record<string, unknown> = {},
    user: User | null = null,
    method = 'POST',
  ) => {
    const message = new IncomingMessage(new Socket());
    message.method = method;
    message.url = pathname;
    let status = 0;
    let payload = '';
    const headers = new Map<string, unknown>();
    const response = {
      writeHead(code: number) { status = code; },
      end(content: string) { payload = content; },
      setHeader(name: string, value: unknown) { headers.set(name, value); },
      getHeader(name: string) { return headers.get(name); },
    } as unknown as ServerResponse;
    await dispatch(message, method, new URL(pathname, 'http://localhost').pathname,
      body, user, response);
    return { status, body: JSON.parse(payload) };
  };

  const register = async (name: string): Promise<User> => {
    const response = await request('/api/auth/register', {
      name, email: `${name}@example.com`, password: 'HandoffTest123!',
    });
    assert.equal(response.status, 201);
    return response.body.user;
  };

  try {
    const owner = await register('owner');
    const member = await register('member');
    const viewer = await register('viewer');
    const outsider = await register('outsider');
    const workspace = await request('/api/workspace', { name: 'Handoff team' }, owner);
    assert.equal(workspace.status, 201);
    const workspaceId = workspace.body.id;
    for (const [user, role] of [[member, 'member'], [viewer, 'viewer']] as const) {
      const added = await request('/api/workspace/member', {
        workspaceId, email: user.email, role,
      }, owner);
      assert.equal(added.status, 201);
    }
    const project = await request('/api/project', { workspaceId, name: 'Delivery' }, owner);
    const agent = await request('/api/agent', {
      workspaceId, name: 'Delivery agent', description: 'Handoff test',
      model: 'fake-model', prompt: 'Test handoff', memoryPolicy: 'workspace',
    }, owner);
    const topic = await request('/api/topic', {
      workspaceId, projectId: project.body.id, agentProfileId: agent.body.id, title: 'Delivery',
    }, owner);
    assert.equal(topic.status, 201);
    const topicId = topic.body.id;
    const input = { workspaceId, topicId, toUserId: member.id };

    assert.equal((await request('/api/handoff', input)).status, 401);
    assert.equal((await request('/api/handoff', input, member)).status, 403);
    assert.equal((await request('/api/handoff', input, viewer)).status, 403);
    assert.equal((await request('/api/handoff', input, outsider)).status, 403);
    for (const targetId of [viewer.id, outsider.id, owner.id, 'missing-user']) {
      const denied = await request('/api/handoff', { ...input, toUserId: targetId }, owner);
      assert.equal(denied.status, 422);
    }

    const created = await request('/api/handoff', input, owner);
    assert.equal(created.status, 201);
    assert.equal(created.body.fromUserId, owner.id);
    assert.equal(created.body.toUserId, member.id);
    const acceptInput = { workspaceId, handoffId: created.body.id };
    assert.equal((await request('/api/handoff/accept', acceptInput, owner)).status, 403);
    const accepted = await request('/api/handoff/accept', acceptInput, member);
    assert.equal(accepted.status, 200);
    assert.ok(accepted.body.acceptedAt);

    const state = await request(`/api/state?workspaceId=${workspaceId}`, {}, member, 'GET');
    assert.equal(state.body.topics[0].operatorUserId, member.id);
    assert.deepEqual(state.body.events.map((event: { type: string }) => event.type),
      ['topic_created', 'handoff_created', 'handoff_accepted']);
    assert.equal((await request('/api/handoff', input, owner)).status, 403);
  } finally {
    await rm(verificationRoot, { recursive: true, force: true });
  }
});
