import { realAcceptance, saveResult } from './real-acceptance.mjs';
import { chromium, expect } from '@playwright/test';
import path from 'node:path';

const context = await realAcceptance('real-runtime');
const results = [];
let browser;
try {
  const statuses = await context.get(`/api/runtimes?workspaceId=${context.workspaceId}`);
  const candidates = (process.env.AGENT_RELAY_REAL_RUNTIMES ?? 'codex,claude-code').split(',');
  const agent = await context.post('/api/agent', { name: 'Real agent', model: process.env.AGENT_RELAY_REAL_MODEL ?? 'default', memoryPolicy: 'project', prompt: 'Respond briefly. Do not use tools or read files.' });
  const topic = await context.post('/api/topic', { projectId: context.projectId, agentProfileId: agent.id, title: 'Real Runtime acceptance' });
  const memory = await context.post('/api/memory', { topicId: topic.id, visibility: 'project', title: 'Acceptance marker', content: 'When asked for the marker, respond RELAY_ACCEPTANCE_OK.' }, context.users.member);
  await context.post('/api/memory/review', { memoryId: memory.id, approve: true });
  browser = await chromium.launch({ executablePath: process.env.AGENT_RELAY_CHROMIUM_PATH || undefined });
  const pages = [];
  for (const name of ['owner', 'member']) {
    const session = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await session.newPage();
    await page.goto(context.server.baseUrl);
    await page.getByLabel('邮箱', { exact: true }).fill(`${name}@real-acceptance.local`);
    await page.getByLabel('密码', { exact: true }).fill('RealAcceptance123!');
    await page.getByRole('button', { name: '登录工作台', exact: true }).click();
    await page.getByRole('button', { name: '进入 Workspace', exact: true }).click();
    await page.getByRole('button', { name: /Real Runtime acceptance/ }).click();
    await page.getByRole('tab', { name: '工作台', exact: true }).click();
    await expect(page.getByText('实时连接已开启', { exact: true })).toBeVisible();
    pages.push(page);
  }
  let user = context.users.owner;
  for (const runtime of candidates) {
    const status = statuses.find((item) => item.name === runtime);
    if (!status?.available) { results.push({ runtime, status: 'unavailable', version: status?.version }); continue; }
    if (user.id !== context.users.owner.id) {
      const offer = await context.post('/api/handoff', { topicId: topic.id, toUserId: user.id });
      await context.post('/api/handoff/accept', { handoffId: offer.id }, user);
    }
    const run = await context.post('/api/run/start', { topicId: topic.id, runtime, prompt: 'Return the acceptance marker from team memory. No tools, no files, no changes.' }, user);
    const deadline = Date.now() + Number(process.env.AGENT_RELAY_REAL_TIMEOUT_MS ?? 60000);
    let state;
    while (Date.now() < deadline) {
      state = await context.get(`/api/state?workspaceId=${context.workspaceId}`, user);
      if (state.runs.find((item) => item.id === run.id)?.finishedAt) break;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    if (!state.runs.find((item) => item.id === run.id)?.finishedAt) {
      await context.post('/api/run/stop', { runId: run.id }, user);
      state = await context.get(`/api/state?workspaceId=${context.workspaceId}`, user);
    }
    const completed = state.runs.find((item) => item.id === run.id);
    const events = state.events.filter((item) => item.runId === run.id);
    const artifact = state.artifacts.find((item) => item.runId === run.id);
    for (const [index, page] of pages.entries()) {
      if (completed.status === 'succeeded') await expect(page.locator('.artifact-list')).toContainText('RELAY_ACCEPTANCE_OK');
      await expect(page.locator('.event-list')).toContainText('团队记忆注入');
      await page.screenshot({ path: path.join(context.output, `${runtime}-${index === 0 ? 'owner' : 'member'}.png`), fullPage: true });
    }
    results.push({ runtime, version: status.version, status: completed.status,
      startedAt: completed.startedAt, finishedAt: completed.finishedAt,
      markerSeen: artifact?.content.includes('RELAY_ACCEPTANCE_OK') ?? false,
      memoryInjected: events.some((item) => item.type === 'memory_injected'),
      artifact, events, browserObservers: ['owner', 'member'] });
    user = context.users.member;
    if (completed.status !== 'succeeded') break;
  }
  const passed = results.filter((item) => item.status === 'succeeded' && item.markerSeen && item.memoryInjected).length >= 2;
  await saveResult(context, { status: passed ? 'passed' : 'incomplete', runtimeStatuses: statuses, results });
  console.log('[real-runtime]', passed ? 'PASS' : 'INCOMPLETE', context.output);
  if (!passed) process.exitCode = 1;
} catch (error) {
  await saveResult(context, { status: 'failed', error: String(error), results });
  throw error;
} finally { await browser?.close(); await context.server.stop(); }
