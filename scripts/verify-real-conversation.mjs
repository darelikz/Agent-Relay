import assert from 'node:assert/strict';
import path from 'node:path';
import { chromium, expect } from '@playwright/test';
import { realAcceptance, saveResult } from './real-acceptance.mjs';

const context = await realAcceptance('real-conversation');
let browser;
const results = [];
try {
  const runtime = process.env.AGENT_RELAY_REAL_RUNTIME ?? 'codex';
  assert.ok(['codex', 'opencode', 'claude-code', 'codebuddy'].includes(runtime));
  const statuses = await context.get(`/api/runtimes?workspaceId=${context.workspaceId}`);
  assert.ok(statuses.find((item) => item.name === runtime)?.available, 'Requested CLI is unavailable');
  const agent = await context.post('/api/agent', { name: '真实共享助手', model: process.env.AGENT_RELAY_REAL_MODEL ?? 'default',
    prompt: 'Answer briefly. Do not call tools, read files, or modify files.', memoryPolicy: 'workspace' });
  const topic = await context.post('/api/topic', { title: '真实双用户共享对话', projectId: context.projectId, agentProfileId: agent.id });
  browser = await chromium.launch({ executablePath: process.env.AGENT_RELAY_CHROMIUM_PATH || undefined });
  const pages = [];
  for (const name of ['owner', 'member']) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    await page.goto(context.server.baseUrl);
    await page.getByLabel('邮箱', { exact: true }).fill(`${name}@real-acceptance.local`);
    await page.getByLabel('密码', { exact: true }).fill('RealAcceptance123!');
    await page.getByRole('button', { name: '登录工作台', exact: true }).click();
    await page.getByRole('button', { name: '进入 Workspace', exact: true }).click();
    await page.getByRole('button', { name: /真实双用户共享对话/ }).click();
    await page.getByRole('tab', { name: '工作台', exact: true }).click();
    pages.push(page);
  }
  const prompts = ['Remember the token ORCHID742 for this conversation. Reply with ORCHID742 only. No tools or files.',
    'What token did the previous user ask you to remember? Reply with that token only. No tools or files.'];
  for (const [index, content] of prompts.entries()) {
    const user = index === 0 ? context.users.owner : context.users.member;
    const request = await context.post('/api/conversation/send', { topicId: topic.id, content, runtime, clientId: `real-${index}` }, user);
    const deadline = Date.now() + Number(process.env.AGENT_RELAY_REAL_TIMEOUT_MS ?? 60000);
    let state;
    do {
      state = await context.get(`/api/state?workspaceId=${context.workspaceId}`);
      if (!['queued', 'running'].includes(state.conversationRequests.find((item) => item.id === request.id)?.status)) break;
      await new Promise((resolve) => setTimeout(resolve, 300));
    } while (Date.now() < deadline);
    let completed = state.conversationRequests.find((item) => item.id === request.id);
    if (['queued', 'running'].includes(completed.status)) {
      await context.post(completed.status === 'queued' ? '/api/conversation/cancel' : '/api/conversation/stop',
        { topicId: topic.id, requestId: request.id }, user);
      state = await context.get(`/api/state?workspaceId=${context.workspaceId}`);
      completed = state.conversationRequests.find((item) => item.id === request.id);
    }
    const reply = state.messages.find((item) => item.requestId === request.id && item.role === 'assistant');
    results.push({ runtime, version: statuses.find((item) => item.name === runtime).version,
      author: user.name, status: completed.status, error: completed.error, reply: reply?.content, contextTruncated: completed.contextTruncated });
    if (completed.status !== 'succeeded' || !reply?.content.includes('ORCHID742')) break;
    for (const [pageIndex, page] of pages.entries()) {
      await expect(page.locator('.conversation-messages')).toContainText(reply.content);
      await page.screenshot({ path: path.join(context.output, `${index}-${pageIndex}.png`), fullPage: true });
    }
  }
  const passed = results.length === 2 && results.every((item) => item.status === 'succeeded' && item.reply.includes('ORCHID742'));
  await saveResult(context, { status: passed ? 'passed' : 'incomplete', execution: 'real CLI, two independent browser sessions', results });
  console.log('[real-conversation]', passed ? 'PASS' : 'INCOMPLETE', context.output);
  if (!passed) process.exitCode = 1;
} catch (error) {
  await saveResult(context, { status: 'failed', error: String(error), results });
  throw error;
} finally { await browser?.close(); await context.server.stop(); }
