import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { chromium, expect } from '@playwright/test';
import { assertConversationViewport } from './conversation-layout.mjs';

const baseUrl = process.env.AGENT_RELAY_REAL_UI_URL ?? 'http://localhost:5173';
const runtime = process.env.AGENT_RELAY_REAL_RUNTIME ?? 'opencode';
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const output = path.resolve('.acceptances/real-ui-conversation', stamp);
const workspaceName = `真实共享对话验收 ${stamp}`;
const topicTitle = '双方共建工作计划';
const token = `RELAY${Date.now()}`;
const password = 'RealUiAcceptance123!';
const contexts = [];
const pages = [];
const videos = [];
const pageErrors = [];
const checks = [];
const results = [];
const browsers = [];
const stages = [];
const recordingStarts = [];
const headful = process.env.AGENT_RELAY_HEADFUL === '1';
const readableRecording = process.env.AGENT_RELAY_READABLE_RECORDING === '1';
const hold = async (page) => { if (readableRecording) await page.waitForTimeout(3500); };
const viewport = headful ? { width: 720, height: 780 } : { width: 1440, height: 900 };
let outcome;
await mkdir(output, { recursive: true });

const step = (message) => console.log('[real-ui-conversation]', message);
const screenshot = (page, name) => page.screenshot({ path: path.join(output, `${name}.png`) });
const captureBoth = async (name) => {
  await Promise.all(pages.map((page, index) => screenshot(page, `${name}-${index === 0 ? 'owner' : 'member'}`)));
  stages.push({ stage: name, time: new Date().toISOString() });
  if (headful) {
    const capture = spawnSync('/usr/sbin/screencapture', ['-x', '-R0,30,1500,880', path.join(output, `${name}-desktop.png`)], { encoding: 'utf8' });
    if (capture.status !== 0) console.warn('[real-ui-conversation] Desktop capture unavailable:', capture.stderr.trim());
  }
};
const register = async (page, name, email, inviteUrl) => {
  await page.goto(inviteUrl ?? baseUrl);
  await page.getByRole('tab', { name: '注册', exact: true }).click();
  await hold(page);
  await page.getByLabel('姓名', { exact: true }).fill(name);
  await page.getByLabel('邮箱', { exact: true }).fill(email);
  await page.getByLabel('密码', { exact: true }).fill(password);
  if (!inviteUrl) await page.getByLabel('邀请码（可选）', { exact: true }).fill('');
  await page.getByRole('button', { name: '创建账号', exact: true }).click();
  await expect(page.locator('.account-shell')).toBeVisible();
  await hold(page);
};
const login = async (page, email) => {
  await page.getByRole('button', { name: '退出登录', exact: true }).click();
  await page.getByRole('tab', { name: '登录', exact: true }).click();
  await hold(page);
  await page.getByLabel('邮箱', { exact: true }).fill(email);
  await page.getByLabel('密码', { exact: true }).fill(password);
  await page.getByRole('button', { name: '登录工作台', exact: true }).click();
  await expect(page.locator('.account-shell')).toBeVisible();
  await hold(page);
};
const enterWorkspace = async (page) => {
  await page.locator('.workspace-list li').filter({ hasText: workspaceName })
    .getByRole('button', { name: '进入 Workspace', exact: true }).click();
  await expect(page.locator('.app-shell')).toBeVisible();
  await hold(page);
};
const openConversation = async (page) => {
  const toggle = page.getByRole('button', { name: '会话列表', exact: true });
  if (await toggle.isVisible()) await toggle.click();
  await page.getByRole('button', { name: new RegExp(topicTitle) }).click();
  await page.getByRole('tab', { name: '工作台', exact: true }).click();
  await expect(page.getByRole('heading', { name: topicTitle, exact: true })).toBeVisible();
  await page.getByLabel('对话 Runtime', { exact: true }).selectOption(runtime);
  await hold(page);
};

try {
  for (const [index, name] of ['owner', 'member'].entries()) {
    const browser = await chromium.launch({ executablePath: process.env.AGENT_RELAY_CHROMIUM_PATH || undefined,
      headless: !headful, slowMo: readableRecording ? 650 : 250,
      args: headful ? [`--window-position=${index * 750},30`, '--window-size=750,880'] : [] });
    browsers.push(browser);
    // Each browser process owns its own non-persistent (incognito) context and cookies.
    const context = await browser.newContext({ viewport,
      recordVideo: { dir: path.join(output, 'raw-video'), size: viewport } });
    contexts.push(context);
    const page = await context.newPage();
    recordingStarts.push(Date.now());
    page.setDefaultTimeout(30000);
    page.on('pageerror', (error) => pageErrors.push({ browser: name, message: error.message }));
    pages.push(page);
    videos.push(page.video());
    if (headful) {
      const cdp = await context.newCDPSession(page);
      const { windowId } = await cdp.send('Browser.getWindowForTarget');
      await cdp.send('Browser.setWindowBounds', { windowId, bounds: { left: index * 750, top: 30, width: 750, height: 880, windowState: 'normal' } });
      await cdp.detach();
    }
  }
  const [owner, member] = pages;
  const ownerEmail = `owner-${stamp}@real-ui.acceptance.local`;
  const memberEmail = `member-${stamp}@real-ui.acceptance.local`;
  await Promise.all(pages.map((page) => page.goto(baseUrl)));
  await captureBoth('00-two-incognito-login-windows');
  step('Registering and logging in both users concurrently in two independent browser processes');
  await Promise.all([register(owner, '验收负责人 A', ownerEmail), register(member, '协作成员 B', memberEmail)]);
  await Promise.all([login(owner, ownerEmail), login(member, memberEmail)]);
  await captureBoth('01-both-logged-in');
  checks.push('Two separate browser processes and incognito contexts; both users registered, logged out and logged in concurrently through web UI');

  await owner.getByLabel('Workspace 名称').fill(workspaceName);
  await owner.getByRole('button', { name: '创建 Workspace', exact: true }).click();
  await expect(owner.locator('.app-shell')).toBeVisible();
  await owner.getByRole('tab', { name: '资源管理', exact: true }).click();
  await hold(owner);
  await owner.getByPlaceholder('例如：交付文档助手').fill('共建工作计划助手');
  await owner.getByLabel('模型').fill(process.env.AGENT_RELAY_REAL_MODEL ?? 'default');
  await owner.getByLabel('Prompt').fill('你是团队的共享助手。根据对话中的真实材料简短回答，保留项目代号，不虚构进展。不要调用工具、读取或修改文件。');
  await owner.getByRole('button', { name: '创建 Agent Profile', exact: true }).click();
  await expect(owner.locator('.agent-list')).toContainText('共建工作计划助手');
  await hold(owner);
  await captureBoth('01a-agent-configuration-page');
  await owner.getByRole('link', { name: '项目管理', exact: true }).click();
  await hold(owner);
  await owner.getByLabel('Project 名称').fill('共享对话验收项目');
  await owner.getByRole('button', { name: '创建 Project', exact: true }).click();
  const setupNavigation = owner.getByRole('button', { name: '会话列表', exact: true });
  if (await setupNavigation.isVisible()) await setupNavigation.click();
  await expect(owner.getByRole('combobox', { name: 'Project', exact: true })).toContainText('共享对话验收项目');
  await owner.getByLabel('Topic 名称').fill(topicTitle);
  await owner.getByRole('button', { name: '创建 Topic', exact: true }).click();
  await expect(owner.getByRole('button', { name: new RegExp(topicTitle) })).toBeVisible();
  const closeSetupNavigation = owner.getByRole('button', { name: '收起会话列表', exact: true });
  if (await closeSetupNavigation.isVisible()) await closeSetupNavigation.click();
  checks.push('Workspace, Agent, Project and Topic created using web UI');
  await screenshot(owner, '02-resources-created');
  await captureBoth('01b-project-management-page');

  step('Adding the logged-in member to the shared Workspace through web UI');
  await owner.getByRole('tab', { name: '成员与权限', exact: true }).click();
  await hold(owner);
  await owner.getByLabel('已注册用户邮箱').fill(memberEmail);
  await owner.locator('.member-add-form').getByLabel('角色').selectOption('member');
  await owner.getByRole('button', { name: '添加成员', exact: true }).click();
  await expect(owner.locator('.member-list li').filter({ hasText: memberEmail })).toContainText('协作成员 B');
  await hold(owner);
  await captureBoth('01c-member-management-page');
  await member.reload();
  await enterWorkspace(member);
  await Promise.all(pages.map(openConversation));
  await captureBoth('02-both-same-empty-conversation');
  for (const page of pages) await assertConversationViewport(page);
  checks.push('Owner added the independently logged-in Member through UI; both entered the same Topic with fully visible composer');
  await expect(member.getByRole('button', { name: '接受 Handoff', exact: true })).not.toBeVisible();
  await expect(member.getByRole('button', { name: '发送消息', exact: true })).toBeVisible();

  const stateResponse = await contexts[0].request.get(`${baseUrl}/api/state`);
  assert.ok(stateResponse.ok());
  const initial = await stateResponse.json();
  const workspace = initial.workspaces.find((item) => item.name === workspaceName);
  assert.ok(workspace);
  const workspaceId = workspace.id;
  const getState = async (context = contexts[0]) => {
    const response = await context.request.get(`${baseUrl}/api/state?workspaceId=${workspaceId}`);
    assert.ok(response.ok());
    return response.json();
  };
  const before = await getState();
  const topic = before.topics.find((item) => item.title === topicTitle);
  assert.ok(topic);
  const runtimeResponse = await contexts[0].request.get(`${baseUrl}/api/runtimes?workspaceId=${workspaceId}`);
  assert.ok(runtimeResponse.ok());
  const runtimeStatus = (await runtimeResponse.json()).find((item) => item.name === runtime);
  assert.equal(runtimeStatus?.available, true, 'Real CLI is available');

  const prompts = [
    `项目代号是 ${token}。已完成：需求初稿。待确认：注册登录验收条件和双用户对话验收条件。请用三条整理已完成、待确认和下一步，并写出项目代号。不调用工具，不读取或修改文件。`,
    '我是另一位成员。基于上一位成员的材料，请复述项目代号，把下一步按今天和明天分成两组，包含注册登录和双用户对话的验收。不调用工具，不读取或修改文件。',
  ];
  step(`Sending two real ${runtime} requests using both browser send buttons`);
  for (const [index, page] of pages.entries()) {
    await page.getByRole('textbox', { name: '对话消息', exact: true }).fill(prompts[index]);
    await page.getByRole('button', { name: '发送消息', exact: true }).click();
    await expect(page.getByRole('textbox', { name: '对话消息', exact: true })).toHaveValue('');
    await expect(pages[1 - index].locator('.conversation-messages')).toContainText(prompts[index]);
    await hold(page);
    await captureBoth(`03-${index === 0 ? 'owner' : 'member'}-sent-visible-to-both`);
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  checks.push('Both authors sent through web UI without Handoff; each message synchronized to the other browser');

  const deadline = Date.now() + Number(process.env.AGENT_RELAY_REAL_TIMEOUT_MS ?? 180000);
  let finalState;
  while (Date.now() < deadline) {
    finalState = await getState();
    const requests = finalState.conversationRequests.filter((item) => item.topicId === topic.id);
    if (requests.length === 2 && requests.every((item) => !['queued', 'running'].includes(item.status))) break;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  const requests = finalState.conversationRequests.filter((item) => item.topicId === topic.id);
  assert.equal(requests.length, 2);
  for (const request of requests) {
    const reply = finalState.messages.find((item) => item.requestId === request.id && item.role === 'assistant');
    results.push({ runtime, version: runtimeStatus.version, author: finalState.users.find((user) => user.id === request.userId)?.name,
      requestId: request.id, status: request.status, error: request.error, reply: reply?.content, contextTruncated: request.contextTruncated });
  }
  assert.ok(results.every((item) => item.status === 'succeeded'), JSON.stringify(results));
  assert.ok(results.every((item) => item.reply?.includes(token)), 'Second author response must recall first author token without receiving it in their message');
  assert.equal(finalState.handoffs.filter((item) => item.topicId === topic.id).length, 0);
  const sharedMessages = finalState.messages.filter((item) => item.topicId === topic.id);
  assert.equal(sharedMessages.length, 4);
  assert.equal(new Set(requests.map((item) => item.userId)).size, 2);
  const memberState = await getState(contexts[1]);
  assert.deepEqual(memberState.messages.filter((item) => item.topicId === topic.id), sharedMessages);
  for (const [index, page] of pages.entries()) {
    await expect(page.locator('.conversation-messages .markdown-body')).toHaveCount(2);
    for (const reply of await page.locator('.conversation-messages .markdown-body').all()) await expect(reply).toContainText(token);
    await expect(page.locator('.conversation-messages')).toContainText('验收负责人 A');
    await expect(page.locator('.conversation-messages')).toContainText('协作成员 B');
    await screenshot(page, `03-${index === 0 ? 'owner' : 'member'}-shared-result`);
    await assertConversationViewport(page);
  }
  await captureBoth('04-both-real-replies');
  checks.push('Two real CLI responses succeeded, both visible in both browsers, second turn recalled first author context');
  const memoryToken = `MEMORY${Date.now()}`;
  step('Member proposing shared memory, Owner publishing, then testing a fresh Topic with a real model');
  await Promise.all(pages.map((page) => page.getByRole('tab', { name: '团队记忆', exact: true }).click()));
  await hold(member);
  await member.getByRole('button', { name: '新建记忆', exact: true }).click();
  await hold(member);
  await member.getByLabel('标题', { exact: true }).fill('团队约定代号');
  await member.getByLabel('内容', { exact: true }).fill(`本团队的记忆代号是 ${memoryToken}。请在有人询问团队记忆代号时准确回复。`);
  await hold(member);
  await member.getByRole('button', { name: '提交记忆审核', exact: true }).click();
  await expect(member.getByRole('dialog')).not.toBeVisible();
  await expect(owner.locator('.memory-library')).toContainText(memoryToken);
  await captureBoth('05-memory-draft-shared');
  await hold(owner);
  await owner.getByRole('button', { name: '发布', exact: true }).click();
  await expect(member.locator('.memory-library .status-published')).toHaveText('已发布');
  await expect(member.locator('.memory-library')).toContainText('验收负责人 A');
  await hold(owner);
  await captureBoth('06-memory-published-visible-to-both');
  const freshTitle = '共享记忆跨对话复验';
  const navigation = owner.getByRole('button', { name: '会话列表', exact: true });
  if (await navigation.isVisible()) await navigation.click();
  await owner.getByLabel('Topic 名称').fill(freshTitle);
  await owner.getByRole('button', { name: '创建 Topic', exact: true }).click();
  await owner.getByRole('button', { name: new RegExp(freshTitle) }).click();
  await owner.getByRole('tab', { name: '共享对话', exact: true }).click();
  await member.reload();
  await enterWorkspace(member);
  const memberNavigation = member.getByRole('button', { name: '会话列表', exact: true });
  if (await memberNavigation.isVisible()) await memberNavigation.click();
  await member.getByRole('button', { name: new RegExp(freshTitle) }).click();
  await member.getByLabel('对话 Runtime', { exact: true }).selectOption(runtime);
  await expect(member.locator('.conversation-message')).toHaveCount(0);
  await member.getByRole('textbox', { name: '对话消息', exact: true }).fill('团队已发布的记忆代号是什么？只回复准确代号，不调用工具、不读取或修改文件。');
  await hold(member);
  await member.getByRole('button', { name: '发送消息', exact: true }).click();
  await expect(member.locator('.conversation-messages .markdown-body')).toContainText(memoryToken, { timeout: 180000 });
  await expect(owner.locator('.conversation-messages .markdown-body')).toContainText(memoryToken);
  const memoryState = await getState();
  const freshTopic = memoryState.topics.find((item) => item.title === freshTitle);
  const freshRequest = memoryState.conversationRequests.find((item) => item.topicId === freshTopic.id);
  assert.equal(freshRequest.status, 'succeeded');
  checks.push('Member shared draft; Owner reviewed and published; both saw author/reviewer; a fresh Topic recalled published memory through real model, without copying token into question or chat history');
  results.push({ runtime, author: '协作成员 B', purpose: 'published memory in a fresh Topic', status: freshRequest.status,
    reply: memoryState.messages.find((item) => item.requestId === freshRequest.id && item.role === 'assistant')?.content });
  await captureBoth('07-new-topic-real-memory-recall');
  await hold(member);
  step('Reloading both browsers and verifying shared history survives');
  for (const page of pages) {
    await page.reload();
    await enterWorkspace(page);
    await openConversation(page);
    await expect(page.locator('.conversation-messages .markdown-body')).toHaveCount(2);
    for (const reply of await page.locator('.conversation-messages .markdown-body').all()) await expect(reply).toContainText(token);
  }
  checks.push('Reload preserved login and the same shared conversation history');
  await member.setViewportSize({ width: 390, height: 844 });
  assert.ok(await member.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await expect(member.getByRole('button', { name: '发送消息', exact: true })).toBeVisible();
  await screenshot(member, '04-mobile-shared-conversation');
  await member.setViewportSize(viewport);
  checks.push('Mobile conversation has no horizontal overflow and retains send control');
  assert.deepEqual(pageErrors, []);
  await screenshot(owner, '05-owner-final');
  await screenshot(member, '06-member-final');
  await captureBoth('05-both-final-after-reload');
  await new Promise((resolve) => setTimeout(resolve, 4000));
  outcome = { status: 'passed', execution: 'Current dev server, full web UI, real CLI, two independent browser processes with incognito contexts and synchronized recordings',
    headful, readableRecording, viewport, recordingStarts, baseUrl, workspaceName, token, checks, results, pageErrors, stages };
} catch (error) {
  await Promise.allSettled(pages.map((page, index) => screenshot(page, `failure-${index}`)));
  outcome = { status: 'failed', execution: 'Current dev server, real CLI, recorded web UI', baseUrl, workspaceName,
    checks, results, error: String(error), pageErrors };
  console.error(error);
  process.exitCode = 1;
} finally {
  // Closing contexts flushes the actual browser recording before publishing evidence.
  await Promise.allSettled(contexts.map((context) => context.close()));
  outcome.videos = [];
  for (const [index, video] of videos.entries()) {
    if (!video) continue;
    const destination = path.join(output, `${index === 0 ? 'owner' : 'member'}.webm`);
    await video.saveAs(destination);
    outcome.videos.push(destination);
  }
  await Promise.allSettled(browsers.map((browser) => browser.close()));
  await writeFile(path.join(output, 'result.json'), JSON.stringify(outcome, null, 2));
  step(`${outcome.status.toUpperCase()} ${output}`);
}
