import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { startAcceptanceServer } from './acceptance-server.mjs';
import { backupState, restoreState } from './state-backup.mjs';

const output = path.resolve('.acceptances/deployment', new Date().toISOString().replace(/[:.]/g, '-'));
await mkdir(output, { recursive: true });
const bundled = process.env.AGENT_RELAY_VERIFY_BUNDLE === '1';
const options = { staticWeb: true, bundled };
let service = await startAcceptanceServer(output, options);
let cookie;
const request = async (url, body) => {
  const response = await fetch(`${service.baseUrl}${url}`, { method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  if (response.headers.get('set-cookie')) cookie = response.headers.get('set-cookie').split(';')[0];
  assert.ok(response.ok, `${url}: ${response.status}`);
  return response.json();
};
const checks = [];
try {
  const html = await (await fetch(service.baseUrl)).text();
  assert.ok(html.includes('/assets/'));
  for (const asset of [...html.matchAll(/(?:src|href)="(\/assets\/[^\"]+)"/g)].map((match) => match[1])) assert.equal((await fetch(`${service.baseUrl}${asset}`)).status, 200);
  assert.equal((await fetch(`${service.baseUrl}/account/overview`)).status, 200);
  assert.match(await (await fetch(`${service.baseUrl}/favicon.svg`)).text(), /<svg/);
  assert.equal((await request('/health')).version, '0.1.0');
  await request('/api/auth/register', { name: 'Deployment', email: 'deployment@acceptance.local', password: 'Deployment123!' });
  const workspace = await request('/api/workspace', { name: 'Deployment team' });
  const project = await request('/api/project', { workspaceId: workspace.id, name: 'Deployment project' });
  const agent = await request('/api/agent', { workspaceId: workspace.id, name: 'Deployment Agent', model: 'fake', memoryPolicy: 'workspace' });
  const topic = await request('/api/topic', { workspaceId: workspace.id, projectId: project.id, agentProfileId: agent.id, title: 'Recovery topic' });
  const memory = await request('/api/memory', { workspaceId: workspace.id, topicId: topic.id, title: 'Recovery memory', content: 'Keep this verified memory', visibility: 'workspace' });
  await request('/api/memory/review', { workspaceId: workspace.id, memoryId: memory.id, approve: true });
  checks.push('static assets, SPA, health, registration and workspace');
  const stateFile = path.join(output, 'state.json');
  const backupFile = path.join(output, 'backup.json');
  await backupState(stateFile, backupFile);
  await assert.rejects(restoreState(backupFile, stateFile), /EEXIST/);
  await service.stop();
  await restoreState(backupFile, stateFile);
  const state = JSON.parse(await readFile(stateFile, 'utf8'));
  state.runs.push({ id: 'interrupted', topicId: topic.id, agentProfileId: agent.id, startedBy: state.users[0].id, runtime: 'codex', status: 'running', startedAt: new Date().toISOString() });
  await writeFile(stateFile, JSON.stringify(state));
  service = await startAcceptanceServer(output, options);
  const restored = await request(`/api/state?workspaceId=${workspace.id}`);
  assert.equal(restored.runs[0].status, 'failed');
  assert.equal(restored.artifacts.length, 1);
  assert.equal(restored.workspaces[0].name, 'Deployment team');
  assert.equal(restored.memories[0].status, 'published');
  assert.ok(restored.auditLogs.some((record) => record.action === '/api/memory/review'));
  checks.push('offline restore, active restore denied, interrupted run recovery');
  const run = await request('/api/run/start', { workspaceId: workspace.id, topicId: topic.id, runtime: 'codex', prompt: 'Recovery verification' });
  let completed;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    completed = await request(`/api/state?workspaceId=${workspace.id}`);
    if (completed.runs.find((item) => item.id === run.id).finishedAt) break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.equal(completed.runs.find((item) => item.id === run.id).status, 'succeeded');
  checks.push('post-recovery fake Run and automatic artifact');
  await service.stop();
  service = await startAcceptanceServer(output, options);
  assert.equal((await request(`/api/state?workspaceId=${workspace.id}`)).artifacts.length, 2);
  checks.push('second restart preserves terminal runs and artifacts without duplicates');
  const active = await request('/api/run/start', { workspaceId: workspace.id, topicId: topic.id, runtime: 'codex', prompt: 'SLOW_RUN' });
  await service.interrupt();
  await service.stop();
  service = await startAcceptanceServer(output, options);
  const recovered = await request(`/api/state?workspaceId=${workspace.id}`);
  assert.equal(recovered.runs.find((item) => item.id === active.id).status, 'failed');
  assert.equal(recovered.artifacts.filter((item) => item.runId === active.id).length, 1);
  checks.push('actual abrupt API interruption, stale lock recovery and active Run finalization');
  await writeFile(path.join(output, 'result.json'), JSON.stringify({ status: 'passed', bundled, checks }, null, 2));
  console.log('[deployment] PASS', output);
} catch (error) { await writeFile(path.join(output, 'result.json'), JSON.stringify({ status: 'failed', checks, error: String(error) }, null, 2)); throw error; }
finally { await service.stop(); }
