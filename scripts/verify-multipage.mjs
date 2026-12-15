import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium, expect } from '@playwright/test';
import { startAcceptanceServer } from './acceptance-server.mjs';

const output = path.resolve('.acceptances/multipage', new Date().toISOString().replace(/[:.]/g, '-'));
await mkdir(output, { recursive: true });
const server = await startAcceptanceServer(output);
let browser;
const results = [];
try {
  browser = await chromium.launch({ executablePath: process.env.AGENT_RELAY_CHROMIUM_PATH || undefined });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const response = await page.request.post(`${server.baseUrl}/api/auth/register`, { data: { name: '页面验收', email: 'pages@acceptance.local', password: 'PagesAcceptance123!' } });
  assert.equal(response.status(), 201);
  await page.request.post(`${server.baseUrl}/api/workspace`, { data: { name: '多页面验收团队' } });
  await page.goto(server.baseUrl);
  await page.getByRole('button', { name: '进入 Workspace', exact: true }).click();
  await page.getByRole('tab', { name: '资源管理', exact: true }).click();
  await page.getByLabel('Prompt').fill('切换页面应保留草稿');
  for (const [link, target, selector] of [
    ['Agent 配置', 'resources/agents', '.agent-form'], ['项目管理', 'resources/projects', '.resource-form'],
    ['能力管理', 'resources/capabilities', '.capability-form'], ['工具调用', 'resources/tools', '.workspace-page']]) {
    await page.getByRole('link', { name: link, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`#/${target}$`));
    await expect(page.locator('.workspace-page:visible')).toHaveCount(1);
    assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1));
    await expect(page.getByRole('heading', { name: link, exact: true })).toBeVisible();
    results.push({ target, selector, singlePage: true });
  }
  await page.goBack();
  await expect(page).toHaveURL(/#\/resources\/capabilities$/);
  await page.goForward();
  await expect(page).toHaveURL(/#\/resources\/tools$/);
  await page.getByRole('link', { name: 'Agent 配置', exact: true }).click();
  await expect(page.getByLabel('Prompt')).toHaveValue('切换页面应保留草稿');
  await page.getByRole('tab', { name: '成员与权限', exact: true }).click();
  for (const [link, target] of [['成员名册', 'members/people'], ['邀请管理', 'members/invites'], ['审计记录', 'members/audit']]) {
    await page.getByRole('link', { name: link, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`#/${target}$`));
    await expect(page.locator('.workspace-page:visible')).toHaveCount(1);
    results.push({ target, singlePage: true });
  }
  for (const [width, height] of [[1440, 900], [800, 650], [390, 600]]) {
    await page.setViewportSize({ width, height });
    assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth + 1));
    await expect(page.getByRole('link', { name: '成员名册', exact: true })).toBeVisible();
    await page.screenshot({ path: path.join(output, `pages-${width}.png`) });
  }
  await page.reload();
  await page.getByRole('button', { name: '进入 Workspace', exact: true }).click();
  // Workspace selection is deliberately not stored; the user re-enters the team after reload.
  await page.getByRole('tab', { name: '成员与权限', exact: true }).click();
  await page.getByRole('link', { name: '审计记录', exact: true }).click();
  assert.deepEqual(errors, []);
  await writeFile(path.join(output, 'result.json'), JSON.stringify({ status: 'passed', results, pageErrors: errors, checks: ['separate URLs', 'back/forward', 'draft retention', 'three viewport bounds'] }, null, 2));
  console.log('[multipage] PASS', output);
} finally { await browser?.close(); await server.stop(); }
