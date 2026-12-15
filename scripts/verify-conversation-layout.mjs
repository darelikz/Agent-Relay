import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium, expect } from '@playwright/test';
import { assertConversationViewport } from './conversation-layout.mjs';
import { startAcceptanceServer } from './acceptance-server.mjs';

const output = path.resolve('.acceptances/conversation-layout', new Date().toISOString().replace(/[:.]/g, '-'));
await mkdir(output, { recursive: true });
const service = await startAcceptanceServer(output);
let browser;
const results = [];
try {
  browser = await chromium.launch({ executablePath: process.env.AGENT_RELAY_CHROMIUM_PATH || undefined });
  const page = await browser.newPage();
  const post = async (url, data) => {
    const response = await page.request.post(`${service.baseUrl}${url}`, { data });
    if (!response.ok()) throw new Error(`${url}: ${response.status()} ${await response.text()}`);
    return response.json();
  };
  await post('/api/auth/register', { name: 'Layout acceptance', email: 'layout@acceptance.local', password: 'LayoutAcceptance123!' });
  const workspace = await post('/api/workspace', { name: 'Layout workspace' });
  const project = await post('/api/project', { workspaceId: workspace.id, name: 'Layout project' });
  const agent = await post('/api/agent', { workspaceId: workspace.id, name: 'Layout agent', model: 'default', memoryPolicy: 'workspace' });
  const topic = await post('/api/topic', { workspaceId: workspace.id, projectId: project.id, agentProfileId: agent.id, title: '双方共建工作计划' });
  await page.goto(service.baseUrl);
  await page.getByRole('button', { name: '进入 Workspace', exact: true }).click();
  await page.getByRole('button', { name: /双方共建工作计划/ }).click();
  await page.getByRole('tab', { name: '工作台', exact: true }).click();
  await post('/api/conversation/send', { workspaceId: workspace.id, topicId: topic.id, runtime: 'codex', clientId: 'layout-acceptance', content: 'Layout acceptance message' });
  await expect(page.locator('.conversation-messages')).toContainText('fixture output');
  for (const [width, height] of [[1440, 900], [960, 800], [800, 650], [390, 844], [390, 600]]) {
    await page.setViewportSize({ width, height });
    await page.screenshot({ path: path.join(output, `${width}-${height}.png`) });
    results.push(await assertConversationViewport(page));
  }
  await page.getByRole('tab', { name: '团队记忆', exact: true }).click();
  await expect(page.getByRole('button', { name: '新建记忆', exact: true })).toBeVisible();
  await page.getByRole('tab', { name: '共享对话', exact: true }).click();
  await assertConversationViewport(page);
  await page.getByRole('textbox', { name: '对话消息', exact: true }).fill('切换页签时保留的本地草稿');
  await page.getByRole('tab', { name: '团队记忆', exact: true }).click();
  await page.getByRole('tab', { name: '共享对话', exact: true }).click();
  await expect(page.getByRole('textbox', { name: '对话消息', exact: true })).toHaveValue('切换页签时保留的本地草稿');
  await page.getByRole('button', { name: '会话列表', exact: true }).click();
  await expect(page.getByRole('button', { name: /双方共建工作计划/ })).toBeVisible();
  await page.getByRole('button', { name: /双方共建工作计划/ }).click();
  await assertConversationViewport(page);
  await page.locator('.conversation-messages').hover();
  await page.mouse.wheel(0, -1000);
  await assertConversationViewport(page);
  await page.mouse.wheel(0, 1000);
  await assertConversationViewport(page);
  await writeFile(path.join(output, 'result.json'), JSON.stringify({ status: 'passed', results }, null, 2));
  console.log('[conversation-layout] PASS', output);
} catch (error) {
  await writeFile(path.join(output, 'result.json'), JSON.stringify({ status: 'failed', error: String(error), results }, null, 2));
  throw error;
} finally { await browser?.close(); await service.stop(); }
