import assert from 'node:assert/strict';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { startAcceptanceServer } from './acceptance-server.mjs';

const output = path.resolve('.acceptances/api', new Date().toISOString().replace(/[:.]/g, '-'));
await mkdir(output, { recursive: true });
const services = await startAcceptanceServer(output, {});
const checks = [];
const request = async (url, { user, body, method = body === undefined ? 'GET' : 'POST', raw, origin } = {}) => {
  const response = await fetch(`${services.apiUrl}${url}`, { method, headers: {
    'Content-Type': 'application/json', ...(user ? { Cookie: user.cookie } : {}), ...(origin ? { Origin: origin } : {}),
  }, body: method === 'GET' ? undefined : raw ?? JSON.stringify(body) });
  return { status: response.status, cookie: response.headers.get('set-cookie')?.split(';')[0], body: await response.json() };
};
const register = async (name) => {
  const response = await request('/api/auth/register', { body: { name, email: `${name}@acceptance.local`, password: 'Acceptance123!' } });
  assert.equal(response.status, 201);
  return { ...response.body.user, cookie: response.cookie };
};
const post = (url, user, body) => request(url, { user, body });
try {
  assert.equal((await request('/api/instance')).body.demo, false);
  assert.equal((await post('/api/demo/login', null, {})).status, 404);
  assert.equal((await request('/api/workspace', { raw: '{', method: 'POST' })).status, 400);
  assert.equal((await request('/api/workspace', { raw: 'null', method: 'POST' })).status, 422);
  assert.equal((await request('/api/workspace', { raw: 'x'.repeat(1024 * 1024 + 2), method: 'POST' })).status, 413);
  const owner = await register('owner');
  const member = await register('member');
  const admin = await register('admin');
  const viewer = await register('viewer');
  const outsider = await register('outsider');
  assert.deepEqual((await request('/api/auth/me', { user: owner })).body.workspaces, []);
  assert.equal((await post('/api/workspace', owner, { name: {} })).status, 422);
  assert.equal((await request('/api/workspace', { user: owner, body: { name: 'Rejected' }, origin: 'https://evil.invalid' })).status, 403);
  const workspaceId = (await post('/api/workspace', owner, { name: 'API team' })).body.id;
  for (const [user, role] of [[member, 'member'], [admin, 'admin'], [viewer, 'viewer']]) {
    assert.equal((await post('/api/workspace/member', owner, { workspaceId, email: user.email, role })).status, 201);
  }
  assert.equal((await request(`/api/state?workspaceId=${workspaceId}`, { user: outsider })).status, 403);
  for (const user of [member, viewer]) assert.equal((await request(`/api/audit?workspaceId=${workspaceId}`, { user })).status, 403);
  assert.equal((await post('/api/workspace/member/role', admin, { workspaceId, userId: owner.id, role: 'viewer' })).status, 403);
  assert.equal((await post('/api/workspace/member/role', owner, { workspaceId, userId: owner.id, role: 'member' })).status, 409);
  assert.equal((await post('/api/workspace/member/remove', owner, { workspaceId, userId: owner.id })).status, 409);
  checks.push('independent registration, origin, roles and tenant isolation');

  const agent = (await post('/api/agent', owner, { workspaceId, name: 'Agent', model: 'fake-model', prompt: 'before', memoryPolicy: 'workspace' })).body;
  const project = (await post('/api/project', owner, { workspaceId, name: 'Project' })).body;
  const topic = (await post('/api/topic', owner, { workspaceId, title: 'Topic', agentProfileId: agent.id, projectId: project.id })).body;
  const topicId = topic.id;
  for (const roleUser of [viewer, outsider]) {
    for (const [url, fields] of [
      ['/api/project', { name: 'Denied' }],
      ['/api/agent', { name: 'Denied', model: 'fake', memoryPolicy: 'workspace' }],
      ['/api/topic', { title: 'Denied', projectId: project.id, agentProfileId: agent.id }],
      ['/api/capability', { name: 'Denied', kind: 'skill', description: 'Denied' }],
      ['/api/memory', { topicId, title: 'Denied', content: 'Denied', visibility: 'workspace' }],
      ['/api/run/start', { topicId, runtime: 'codex' }],
      ['/api/handoff', { topicId, toUserId: member.id }],
      ['/api/workspace/invite', { role: 'member' }],
    ]) assert.equal((await post(url, roleUser, { workspaceId, ...fields })).status, 403, `${url} denies ${roleUser.name}`);
  }
  checks.push('viewer and cross-workspace write API matrix');
  assert.equal((await post('/api/capability', owner, { workspaceId, kind: 'plugin', name: 'Not supported', description: 'Legacy only' })).status, 422);
  assert.equal((await post('/api/agent/update', owner, { workspaceId, agentId: agent.id, name: 'Agent', model: 'fake-model', memoryPolicy: 'workspace', plugins: ['new-plugin'] })).status, 422);
  checks.push('demo disabled in normal mode and new plugin registration/binding rejected');
  assert.equal((await post('/api/agent/update', viewer, { workspaceId, agentId: agent.id, name: 'No', model: 'fake', memoryPolicy: 'workspace' })).status, 403);
  const starts = await Promise.all([0, 1].map(() => post('/api/run/start', owner, { workspaceId, topicId, runtime: 'codex', prompt: 'SLOW_RUN' })));
  assert.deepEqual(starts.map((result) => result.status).sort(), [201, 409]);
  const runId = starts.find((result) => result.status === 201).body.id;
  assert.equal((await post('/api/run/stop', member, { workspaceId, runId })).status, 403);
  assert.equal((await post('/api/handoff', owner, { workspaceId, topicId, toUserId: member.id })).status, 409);
  assert.equal((await post('/api/agent/update', owner, { workspaceId, agentId: agent.id, name: 'Edited', model: 'fake-model', prompt: 'after', memoryPolicy: 'workspace' })).status, 200);
  assert.equal((await post('/api/run/stop', owner, { workspaceId, runId })).status, 200);
  assert.equal((await post('/api/run/stop', owner, { workspaceId, runId })).status, 200);
  let state = (await request(`/api/state?workspaceId=${workspaceId}`, { user: owner })).body;
  assert.equal(state.runs[0].status, 'stopped');
  assert.equal(state.runs[0].agentSnapshot.prompt, 'before');
  assert.equal(state.artifacts.filter((item) => item.runId === runId).length, 1);
  checks.push('single active run, stop permissions, artifact idempotency, immutable agent snapshot');

  const input = { workspaceId, topicId, toUserId: member.id };
  const offered = (await post('/api/handoff', owner, input)).body;
  assert.equal((await post('/api/handoff', owner, input)).status, 409);
  assert.equal((await post('/api/handoff/cancel', owner, { workspaceId, handoffId: offered.id })).status, 200);
  assert.equal((await post('/api/handoff/accept', member, { workspaceId, handoffId: offered.id })).status, 409);
  const second = (await post('/api/handoff', owner, input)).body;
  assert.equal((await post('/api/handoff/accept', member, { workspaceId, handoffId: second.id })).status, 200);
  assert.equal((await post('/api/handoff/accept', member, { workspaceId, handoffId: second.id })).status, 409);
  checks.push('handoff cancel, duplicate offer and duplicate accept');
  const back = (await post('/api/handoff', member, { workspaceId, topicId, toUserId: owner.id })).body;
  await post('/api/workspace/member/role', owner, { workspaceId, userId: owner.id, role: 'owner' });
  await post('/api/handoff/accept', owner, { workspaceId, handoffId: back.id });
  const invalidated = (await post('/api/handoff', owner, { workspaceId, topicId, toUserId: member.id })).body;
  await post('/api/workspace/member/role', owner, { workspaceId, userId: member.id, role: 'viewer' });
  assert.equal((await post('/api/handoff/accept', member, { workspaceId, handoffId: invalidated.id })).status, 403);
  await post('/api/handoff/cancel', owner, { workspaceId, handoffId: invalidated.id });
  await post('/api/workspace/member/role', owner, { workspaceId, userId: member.id, role: 'member' });
  checks.push('handoff target role revocation');

  const invite = await post('/api/workspace/invite', owner, { workspaceId, role: 'member' });
  assert.equal(invite.status, 201);
  const invites = await request(`/api/workspace/invites?workspaceId=${workspaceId}`, { user: owner });
  assert.equal(JSON.stringify(invites.body).includes('tokenHash'), false);
  const inviteId = invites.body[0].id;
  assert.equal((await post('/api/workspace/invites/revoke', owner, { workspaceId, inviteId })).status, 200);
  assert.equal((await post('/api/workspace/invites/revoke', owner, { workspaceId, inviteId })).status, 409);
  const invitationToken = invite.body.token;
  assert.ok(invitationToken);
  assert.equal((await post('/api/auth/register', null, { name: 'Revoked', email: 'revoked@acceptance.local', password: 'Acceptance123!', invitationToken })).status, 403);
  checks.push('invitation revocation and token sanitization');
  const audit = (await request(`/api/audit?workspaceId=${workspaceId}`, { user: owner })).body;
  assert.ok(audit.records.some((record) => record.action === '/api/agent/update'));
  assert.ok(audit.records.every((record) => record.workspaceId === workspaceId));
  const originalAuditCount = audit.total;
  await post('/api/agent/update', owner, { workspaceId, agentId: agent.id, name: 'Edited', description: '', model: 'fake-model', prompt: 'after', memoryPolicy: 'workspace' });
  assert.equal((await request(`/api/audit?workspaceId=${workspaceId}`, { user: owner })).body.total, originalAuditCount);
  assert.ok((await request(`/api/audit?workspaceId=${workspaceId}&offset=1`, { user: admin })).body.records.every((record) => !['passwordHash', 'token', 'prompt'].some((key) => key in record)));
  const invalidBinding = await post('/api/agent/update', owner, { workspaceId, agentId: agent.id, name: 'Edited', model: 'fake-model', memoryPolicy: 'workspace', skills: ['missing-capability'] });
  assert.equal(invalidBinding.status, 422);
  assert.equal((await request(`/api/state?workspaceId=${workspaceId}`, { user: owner })).body.agents[0].prompt, 'after');
  const nextRun = await post('/api/run/start', owner, { workspaceId, topicId, runtime: 'codex', prompt: 'SLOW_RUN' });
  assert.equal(nextRun.status, 201);
  assert.equal(nextRun.body.agentSnapshot.prompt, 'after');
  assert.equal((await post('/api/run/stop', owner, { workspaceId, runId: nextRun.body.id })).status, 200);
  checks.push('agent update rejects invalid binding and next Run uses edited snapshot');

  const raceInvite = await post('/api/workspace/invite', owner, { workspaceId, role: 'member' });
  const raceId = (await request(`/api/workspace/invites?workspaceId=${workspaceId}`, { user: owner })).body.find((item) => item.status === 'pending').id;
  const raced = await Promise.all([
    post('/api/workspace/invites/revoke', owner, { workspaceId, inviteId: raceId }),
    post('/api/auth/register', null, { name: 'Race', email: 'race@acceptance.local', password: 'Acceptance123!', invitationToken: raceInvite.body.token }),
  ]);
  assert.equal(raced.filter((item) => item.status < 400).length, 1);
  assert.equal((await post('/api/auth/register', null, { name: 'Race again', email: 'race-again@acceptance.local', password: 'Acceptance123!', invitationToken: raceInvite.body.token })).status, 403);
  checks.push('invitation consume/revoke race has exactly one winner');
  checks.push('audit visibility and persistence');

  const otherWorkspaceId = (await post('/api/workspace', outsider, { name: 'Other team' })).body.id;
  const streamAbort = new AbortController();
  const stream = await fetch(`${services.apiUrl}/api/events?workspaceId=${workspaceId}`, { headers: { Cookie: member.cookie }, signal: streamAbort.signal });
  assert.equal(stream.status, 200);
  const reader = stream.body.getReader();
  await reader.read();
  let notifications = '';
  const readUpdates = (async () => { try { while (true) { const next = await reader.read(); if (next.done) break; notifications += new TextDecoder().decode(next.value); } } catch {} })();
  await post('/api/project', outsider, { workspaceId: otherWorkspaceId, name: 'Other only' });
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal(notifications.includes('state-updated'), false);
  await post('/api/project', owner, { workspaceId, name: 'Stream visible' });
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.ok(notifications.includes('state-updated'));
  const beforeCapability = notifications;
  assert.equal((await post('/api/capability', owner, { workspaceId, kind: 'mcp', name: 'SSE capability',
    description: 'Launch configuration is admin-only', command: 'node', args: ['admin-only-server.cjs'] })).status, 201);
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.ok(notifications.length > beforeCapability.length, 'management change must notify workspace subscribers');
  for (const user of [member, viewer]) {
    const publicState = (await request(`/api/state?workspaceId=${workspaceId}`, { user })).body;
    assert.equal(JSON.stringify(publicState.capabilities).includes('admin-only-server.cjs'), false);
  }
  assert.ok(JSON.stringify((await request(`/api/state?workspaceId=${workspaceId}`, { user: owner })).body.capabilities).includes('admin-only-server.cjs'));
  await post('/api/workspace/member/remove', owner, { workspaceId, userId: member.id });
  await readUpdates;
  assert.equal((await request(`/api/state?workspaceId=${workspaceId}`, { user: member })).status, 403);
  streamAbort.abort();
  checks.push('workspace-scoped SSE and removed member stream closure');
  checks.push('MCP configuration redaction preserves admin state and workspace update notifications');

  const statePath = path.join(output, 'state.json');
  await rename(statePath, `${statePath}.saved`);
  await mkdir(statePath);
  assert.equal((await post('/api/workspace', owner, { name: 'Must rollback' })).status, 500);
  await rm(statePath, { recursive: true });
  await rename(`${statePath}.saved`, statePath);
  assert.equal((await request('/api/auth/me', { user: owner })).body.workspaces.some((item) => item.name === 'Must rollback'), false);
  const created = await Promise.all(Array.from({ length: 8 }, (_, index) => post('/api/project', owner, { workspaceId, name: `Concurrent ${index}` })));
  assert.ok(created.every((result) => result.status === 201));
  const persisted = JSON.parse(await readFile(statePath, 'utf8'));
  assert.equal(persisted.projects.filter((item) => item.name.startsWith('Concurrent')).length, 8);
  checks.push('write-failure rollback and concurrent commits');
  const limited = await Promise.all(Array.from({ length: 12 }, () => post('/api/auth/login', null, { email: 'missing@acceptance.local', password: 'WrongPassword' })));
  assert.ok(limited.some((result) => result.status === 429));
  checks.push('login attempt rate limiting');
  await writeFile(path.join(output, 'result.json'), JSON.stringify({ status: 'passed', checks }, null, 2));
  console.log('[api-acceptance] PASS', output);
} catch (error) {
  await writeFile(path.join(output, 'result.json'), JSON.stringify({ status: 'failed', checks, error: String(error) }, null, 2));
  throw error;
} finally { await services.stop(); }
