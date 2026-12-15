import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium, expect } from '@playwright/test';
import { startAcceptanceServer } from './acceptance-server.mjs';

const output = path.resolve('.acceptances/shared-memory', new Date().toISOString().replace(/[:.]/g, '-'));
await mkdir(output, { recursive: true });
const service = await startAcceptanceServer(output);
let browser;
const pages = [];
const errors = [];
const checks = [];
try {
  browser = await chromium.launch({ executablePath: process.env.AGENT_RELAY_CHROMIUM_PATH || undefined });
  const contexts = {};
  const users = {};
  const post = async (who, url, data, status = 201) => {
    const response = await contexts[who].request.post(`${service.baseUrl}${url}`, { data });
    assert.equal(response.status(), status, `${url}: ${await response.text()}`);
    return response.json();
  };
  for (const who of ['owner', 'member', 'viewer']) {
    contexts[who] = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    users[who] = (await post(who, '/api/auth/register', { name: `Memory ${who}`, email: `${who}@memory.acceptance.local`, password: 'SharedMemory123!' })).user;
  }
  const workspace = await post('owner', '/api/workspace', { name: '共享记忆验收' });
  for (const who of ['member', 'viewer']) await post('owner', '/api/workspace/member', { workspaceId: workspace.id, email: users[who].email, role: who });
  const project = await post('owner', '/api/project', { workspaceId: workspace.id, name: '交付项目' });
  const agent = await post('owner', '/api/agent', { workspaceId: workspace.id, name: '记忆助手', model: 'default', prompt: 'Use reviewed memory.', memoryPolicy: 'workspace' });
  const topic = await post('owner', '/api/topic', { workspaceId: workspace.id, projectId: project.id, agentProfileId: agent.id, title: '共享记忆来源' });
  const open = async (who) => {
    const page = await contexts[who].newPage();
    pages.push(page);
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(service.baseUrl);
    await page.getByRole('button', { name: '进入 Workspace', exact: true }).click();
    await page.getByRole('button', { name: /共享记忆来源/ }).click();
    await page.getByRole('tab', { name: '团队记忆', exact: true }).click();
    return page;
  };
  const owner = await open('owner');
  const member = await open('member');
  const viewer = await open('viewer');
  await expect(viewer.getByRole('button', { name: '新建记忆', exact: true })).toHaveCount(0);
  await member.getByRole('button', { name: '新建记忆', exact: true }).click();
  await member.getByLabel('标题', { exact: true }).fill('共享交付偏好');
  await member.getByLabel('内容', { exact: true }).fill('交付时先给结论，复验代号 MEMORY908。');
  await member.getByLabel('标签', { exact: true }).fill('交付, 结论');
  await contexts.member.setOffline(true);
  await member.getByRole('button', { name: '提交记忆审核', exact: true }).click();
  await expect(member.getByLabel('内容', { exact: true })).toHaveValue('交付时先给结论，复验代号 MEMORY908。');
  await contexts.member.setOffline(false);
  await member.getByRole('button', { name: '提交记忆审核', exact: true }).click();
  await expect(member.getByRole('dialog')).not.toBeVisible();
  await expect(owner.locator('.memory-library')).toContainText('共享交付偏好');
  await expect(owner.locator('.memory-library')).toContainText('Memory member');
  await expect(member.getByRole('button', { name: '发布', exact: true })).toHaveCount(0);
  await owner.getByRole('button', { name: '发布', exact: true }).click();
  await expect(member.locator('.memory-list .status-published')).toHaveText('已发布');
  await expect(viewer.locator('.memory-library .memory-list')).toContainText('MEMORY908');
  await expect(member.locator('.memory-library')).toContainText('Memory owner');
  checks.push('Member draft survives offline failure; Owner publishes; all three roles see shared memory, author and reviewer; Viewer has no writes');
  await member.getByRole('searchbox', { name: '搜索团队记忆', exact: true }).fill('不存在的关键词');
  await expect(member.locator('.memory-library .memory-list li')).toHaveCount(0);
  await member.getByRole('searchbox', { name: '搜索团队记忆', exact: true }).fill('交付');
  await expect(member.locator('.memory-library .memory-list li')).toHaveCount(1);
  await member.getByRole('searchbox', { name: '搜索团队记忆', exact: true }).fill('');
  await member.getByRole('button', { name: /^待审核/ }).click();
  await expect(member.locator('.memory-library .memory-list li')).toHaveCount(0);
  await member.getByRole('button', { name: /^已发布/ }).click();
  await expect(member.locator('.memory-library .memory-list li')).toHaveCount(1);
  await member.getByRole('combobox', { name: '记忆范围', exact: true }).selectOption('project');
  await expect(member.locator('.memory-library .memory-list li')).toHaveCount(0);
  await member.getByRole('combobox', { name: '记忆范围', exact: true }).selectOption('workspace');
  await expect(member.locator('.memory-library .memory-list li')).toHaveCount(1);
  await member.getByRole('tab', { name: '共享对话', exact: true }).click();
  await member.getByRole('textbox', { name: '对话消息', exact: true }).fill('Use shared memory from a new run.');
  await member.getByRole('button', { name: '发送消息', exact: true }).click();
  await expect(member.locator('.conversation-messages')).toContainText('memory=true');
  await member.getByRole('button', { name: '整理为记忆', exact: true }).click();
  await expect(member.getByRole('dialog')).toBeVisible();
  await expect(member.getByLabel('内容', { exact: true })).toHaveValue(/memory=true/);
  await member.getByRole('button', { name: '取消', exact: true }).click();
  await expect(member.getByRole('dialog')).not.toBeVisible();
  checks.push('Search works; published memory injected into a new request; assistant reply can prefill a reviewable draft without automatic publication');
  for (const [width, height] of [[1440, 900], [800, 650], [390, 600]]) {
    await member.setViewportSize({ width, height });
    await member.screenshot({ path: path.join(output, `memory-${width}.png`) });
    assert.ok(await member.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth));
    await expect(member.getByRole('button', { name: '新建记忆', exact: true })).toBeVisible();
  }
  await member.getByRole('button', { name: '新建记忆', exact: true }).click();
  await expect(member.getByLabel('标题', { exact: true })).toBeFocused();
  await member.screenshot({ path: path.join(output, 'mobile-memory-editor.png') });
  assert.ok(await member.locator('dialog').evaluate((dialog) => {
    const rect = dialog.getBoundingClientRect();
    return rect.top >= 0 && rect.bottom <= innerHeight && rect.width <= innerWidth;
  }));
  await member.keyboard.press('Escape');
  await expect(member.getByRole('dialog')).not.toBeVisible();
  checks.push('Status/scope filters, mobile editor bounds, initial focus and Escape dismissal work');
  assert.deepEqual(errors, []);
  await writeFile(path.join(output, 'result.json'), JSON.stringify({ status: 'passed', execution: 'Isolated fake CLI, real memory storage/review/UI', checks, errors }, null, 2));
  console.log('[shared-memory] PASS', output);
} catch (error) {
  await Promise.allSettled(pages.map((page, index) => page.screenshot({ path: path.join(output, `failure-${index}.png`) })));
  await writeFile(path.join(output, 'result.json'), JSON.stringify({ status: 'failed', checks, error: String(error), errors }, null, 2));
  throw error;
} finally { await browser?.close(); await service.stop(); }
