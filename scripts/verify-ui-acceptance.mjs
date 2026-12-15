import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { chromium, expect } from '@playwright/test';
import { startAcceptanceServer } from './acceptance-server.mjs';

let baseUrl;
const runId = new Date().toISOString().replace(/[:.]/g, '-');
const outputRoot = path.resolve(import.meta.dirname, '..', '.acceptances', 'ui', runId);
const verificationRoot = path.join(outputRoot, 'fixtures');
const workspaceName = 'Agent Relay 验收团队';
const pages = [];
const pageErrors = [];
const developmentState = path.resolve(import.meta.dirname, '..', '.data/state.json');
const originalDevelopmentState = await readFile(developmentState).catch((error) => {
  if (error.code === 'ENOENT') return undefined;
  throw error;
});

const fakeMcpServer = `
const readline = require('node:readline');
const input = readline.createInterface({ input: process.stdin });
input.on('line', (line) => {
  const message = JSON.parse(line);
  if (message.method === 'initialize') {
    process.stdout.write(JSON.stringify({
      id: message.id,
      jsonrpc: '2.0',
      result: { capabilities: { tools: {} } },
    }) + '\\n');
    return;
  }
  if (message.method === 'tools/list') {
    process.stdout.write(JSON.stringify({
      id: message.id,
      jsonrpc: '2.0',
      result: {
        tools: [{
          name: 'echo',
          description: 'Echo a tool call argument',
          inputSchema: { type: 'object' },
        }],
      },
    }) + '\\n');
    return;
  }
  if (message.method === 'tools/call') {
    process.stdout.write(JSON.stringify({
      id: message.id,
      jsonrpc: '2.0',
      result: {
        content: [{ type: 'text', text: 'echo:' + message.params.arguments.message }],
      },
    }) + '\\n');
  }
});
`;

let browser;
let services;

const screenshot = (page, name) => page.screenshot({
  path: path.join(outputRoot, `${name}.png`),
  fullPage: true,
});

const registerUser = async (page, { email, name, password, inviteUrl }) => {
  await page.goto(inviteUrl ?? baseUrl);
  await expect(page.getByRole('button', { name: '进入接力演示', exact: true })).toHaveCount(0);
  await page.getByRole('tab', { name: '注册' }).click();
  await page.getByLabel('姓名').fill(name);
  await page.getByLabel('邮箱').fill(email);
  await page.getByLabel('密码').fill(password);
  if (!inviteUrl) await page.getByLabel('邀请码（可选）').fill('');
  await page.getByRole('button', { name: '创建账号' }).click();
  await page.waitForSelector('.account-shell');
};

const enterWorkspace = async (page) => {
  await page.locator('.workspace-list li').filter({ hasText: workspaceName })
    .getByRole('button', { name: '进入 Workspace', exact: true }).click();
  await page.waitForSelector('.app-shell');
  await expect(page.locator('.workspace-context strong')).toHaveText(workspaceName);
};

const trackPage = (page) => {
  pages.push(page);
  page.on('pageerror', (error) => pageErrors.push(error.message));
  return page;
};

try {
  await mkdir(outputRoot, { recursive: true });
  await mkdir(verificationRoot, { recursive: true });
  services = await startAcceptanceServer(outputRoot);
  baseUrl = services.baseUrl;
  browser = await chromium.launch({ executablePath: process.env.AGENT_RELAY_CHROMIUM_PATH || undefined });
  await writeFile(
    path.join(verificationRoot, 'fake-mcp-server.cjs'),
    fakeMcpServer,
    'utf8',
  );

  const ownerContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const owner = trackPage(await ownerContext.newPage());
  const ownerEmail = `owner-${Date.now()}@agent-relay.local`;
  const memberEmail = `member-${Date.now()}@agent-relay.local`;
  const password = 'AgentRelay123!';

  await registerUser(owner, {
    email: ownerEmail,
    name: '验收 Owner',
    password,
  });
  await screenshot(owner, '01-owner-account-home');
  await expect(owner.locator('.workspace-list li')).toHaveCount(0);
  await expect(owner.getByRole('heading', { name: '创建 Workspace', exact: true })).toBeVisible();

  await owner.getByRole('button', { name: '退出登录', exact: true }).click();
  await owner.getByRole('tab', { name: '登录', exact: true }).click();
  await owner.getByLabel('邮箱', { exact: true }).fill(ownerEmail);
  await owner.getByLabel('密码', { exact: true }).fill(password);
  await owner.getByRole('button', { name: '登录工作台', exact: true }).click();
  await owner.waitForSelector('.account-shell');
  await screenshot(owner, '01b-owner-login');

  await owner.getByLabel('Workspace 名称').fill(workspaceName);
  await owner.getByRole('button', { name: '创建 Workspace' }).click();
  await owner.waitForSelector('.app-shell');
  await expect(owner.locator('.workspace-context strong')).toHaveText(workspaceName);
  await expect(owner.getByRole('combobox', { name: 'Agent', exact: true }))
    .not.toContainText('Default Agent');
  await expect(owner.getByRole('combobox', { name: 'Project', exact: true }))
    .not.toContainText('Demo Project');
  await owner.getByRole('button', { name: '返回账号首页', exact: true }).click();
  await owner.getByLabel('Workspace 名称').fill('验收第二团队');
  await owner.getByRole('button', { name: '创建 Workspace', exact: true }).click();
  await expect(owner.locator('.workspace-context strong')).toHaveText('验收第二团队');
  await owner.getByRole('button', { name: '返回账号首页', exact: true }).click();
  await enterWorkspace(owner);
  await screenshot(owner, '02-workspace-created');

  await owner.getByRole('tab', { name: '资源管理' }).click();
  await owner.getByPlaceholder('例如：交付文档助手').fill('验收 Agent');
  await owner.getByPlaceholder('这个 Agent 负责什么').fill('执行 MCP 工具调用验收。');
  await owner.getByLabel('Prompt').fill('You are the acceptance agent.');
  await owner.getByLabel('记忆范围').selectOption('project');
  await owner.getByRole('button', { name: '创建 Agent Profile' }).click();
  await owner.getByRole('link', { name: '项目管理', exact: true }).click();
  await owner.getByPlaceholder('例如：客户交付').fill('验收项目');
  await owner.getByRole('button', { name: '创建 Project' }).click();
  await owner.waitForTimeout(500);
  await screenshot(owner, '03-agent-and-project-created');
  await owner.getByRole('link', { name: 'Agent 配置', exact: true }).click();
  await owner.getByRole('button', { name: '编辑 Agent', exact: true }).click();
  await owner.getByLabel('Prompt').fill('You are the edited acceptance agent.');
  await ownerContext.setOffline(true);
  await owner.getByRole('button', { name: '保存 Agent Profile', exact: true }).click();
  await expect(owner.locator('.error-banner')).toBeVisible();
  await expect(owner.getByLabel('Prompt')).toHaveValue('You are the edited acceptance agent.');
  await ownerContext.setOffline(false);
  await owner.getByRole('button', { name: '保存 Agent Profile', exact: true }).click();
  await expect(owner.getByRole('button', { name: '创建 Agent Profile', exact: true })).toBeVisible();

  await owner.getByPlaceholder('例如：整理客户交付文档').fill('MCP 工具调用验收');
  await owner.getByRole('button', { name: '创建 Topic' }).click();
  await owner.waitForTimeout(500);
  await screenshot(owner, '04-topic-created');

  await owner.getByRole('link', { name: '能力管理', exact: true }).click();
  await owner.getByLabel('类型').selectOption('mcp');
  await owner.getByPlaceholder('例如：文档检索').fill('验收 MCP');
  await owner.getByPlaceholder('说明这个能力能做什么、什么时候使用。').fill('返回 tools/call 验收结果。');
  await owner.getByLabel('MCP 启动命令').fill('node');
  await owner.getByLabel('启动参数').fill(
    path.join(verificationRoot, 'fake-mcp-server.cjs'),
  );
  await owner.getByRole('button', { name: '注册 Capability' }).click();
  await owner.getByRole('button', { name: '发现工具' }).click();
  await expect(owner.locator('.mcp-tool-list strong')).toHaveText('echo');
  await screenshot(owner, '05-mcp-tool-discovered');

  await owner.getByRole('tab', { name: '成员与权限' }).click();
  await owner.getByRole('link', { name: '邀请管理', exact: true }).click();
  await owner.locator('.workspace-page:visible').getByLabel('角色').selectOption('member');
  await owner.getByRole('button', { name: '生成邀请链接' }).click();
  const inviteLink = await owner.locator('.workspace-page:visible .invitation-link').inputValue();
  await screenshot(owner, '06-invitation-created');
  await owner.getByRole('button', { name: '生成邀请链接' }).click();
  await expect(owner.getByRole('button', { name: '撤销邀请' })).toHaveCount(2);
  await owner.getByRole('button', { name: '撤销邀请' }).last().click();
  await expect(owner.getByText('已撤销', { exact: false })).toBeVisible();

  const memberContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const member = trackPage(await memberContext.newPage());
  await registerUser(member, {
    email: memberEmail,
    name: '验收 Member',
    password,
    inviteUrl: inviteLink,
  });
  await screenshot(member, '07-member-joined-workspace');
  await enterWorkspace(member);

  await owner.reload();
  await enterWorkspace(owner);
  await owner.getByRole('button', { name: /MCP 工具调用验收/ }).click();
  await owner.getByRole('tab', { name: '工作台' }).click();
  await owner.getByText('历史运行与兼容操作', { exact: true }).click();
  await owner.getByLabel('Handoff 给').selectOption({ label: '验收 Member' });
  await owner.getByRole('button', { name: '转交 Topic' }).click();
  await screenshot(owner, '08-owner-created-handoff');

  await member.getByRole('button', { name: /MCP 工具调用验收/ }).click();
  await member.getByRole('tab', { name: '工作台' }).click();
  await member.getByText('历史运行与兼容操作', { exact: true }).click();
  await member.getByRole('button', { name: '接受 Handoff' }).click();
  await screenshot(member, '09-member-accepted-handoff');

  await member.getByRole('tab', { name: '团队记忆', exact: true }).click();
  await member.getByRole('button', { name: '新建记忆', exact: true }).click();
  await member.getByPlaceholder('例如：客户演示偏好').fill('客户偏好简短结论');
  await member
    .getByPlaceholder('写清楚这条经验以后如何复用。')
    .fill('演示时先给结论，再给证据和后续计划。');
  await member.getByPlaceholder('交付, 客户偏好').fill('客户偏好, 交付');
  await member.getByLabel('生效范围').selectOption('project');
  await member.getByRole('button', { name: '提交记忆审核' }).click();
  await expect(member.locator('.memory-list .status-draft')).toHaveText('待审核');
  await expect(member.getByRole('button', { name: '发布', exact: true })).toHaveCount(0);
  await screenshot(member, '10-member-proposed-memory');

  await member.getByRole('tab', { name: '资源管理' }).click();
  await member.getByRole('link', { name: '工具调用', exact: true }).click();
  await member.getByLabel('echo 参数 JSON').fill('{"message":"hello from member"}');
  await member.getByRole('button', { name: '请求调用' }).click();
  await expect(member.locator('.mcp-call-list .status-pending')).toHaveText('待审批');
  await screenshot(member, '11-member-requested-tool-call');

  if ((await member.getByRole('button', { name: '批准' }).count()) !== 0) {
    throw new Error('Member should not see the approval button.');
  }

  await owner.reload();
  await enterWorkspace(owner);
  await owner.getByRole('button', { name: /MCP 工具调用验收/ }).click();
  await owner.getByRole('tab', { name: '资源管理' }).click();
  await owner.getByRole('link', { name: '工具调用', exact: true }).click();
  await owner.getByRole('button', { name: '批准' }).click();
  await expect(owner.locator('.mcp-call-list .status-approved')).toHaveText('已批准');
  await screenshot(owner, '12-owner-approved-tool-call');
  await owner.getByRole('button', { name: '执行 tools/call' }).click();
  await expect(owner.locator('.mcp-call-list .status-succeeded')).toHaveText('已返回');
  await screenshot(owner, '13-owner-executed-tool-call');

  await member.reload();
  await enterWorkspace(member);
  await member.getByRole('button', { name: /MCP 工具调用验收/ }).click();
  await member.getByRole('tab', { name: '工作台' }).click();
  await member.getByText('历史运行与兼容操作', { exact: true }).click();
  await member.getByText('echo:hello from member').waitFor();
  await screenshot(member, '14-member-sees-tool-result');

  await owner.getByRole('tab', { name: '工作台' }).click();
  await owner.getByRole('tab', { name: '团队记忆', exact: true }).click();
  await owner.getByRole('button', { name: '发布', exact: true }).click();
  await expect(owner.locator('.memory-list .status-published')).toHaveText('已发布');
  await screenshot(owner, '15-owner-published-memory');

  await member.reload();
  await enterWorkspace(member);
  await member.getByRole('button', { name: /MCP 工具调用验收/ }).click();
  await member.getByRole('tab', { name: '工作台' }).click();
  await member.getByRole('tab', { name: '团队记忆', exact: true }).click();
  await expect(member.locator('.memory-library .memory-item-header strong'))
    .toHaveText('客户偏好简短结论');
  await screenshot(member, '16-member-sees-published-memory');
  await member.getByRole('button', { name: '新建记忆', exact: true }).click();
  await memberContext.setOffline(true);
  await member.getByPlaceholder('例如：客户演示偏好').fill('Keep failed draft');
  await member.getByPlaceholder('写清楚这条经验以后如何复用。').fill('Draft must survive offline failure');
  await member.getByRole('button', { name: '提交记忆审核', exact: true }).click();
  await expect(member.locator('.error-banner')).toBeVisible();
  await expect(member.getByPlaceholder('例如：客户演示偏好')).toHaveValue('Keep failed draft');
  await owner.getByRole('tab', { name: '资源管理', exact: true }).click();
  await owner.getByRole('link', { name: '项目管理', exact: true }).click();
  await owner.getByPlaceholder('例如：客户交付').fill('Offline update project');
  await owner.getByRole('button', { name: '创建 Project', exact: true }).click();
  await expect(owner.getByRole('combobox', { name: 'Project', exact: true })).toContainText('Offline update project');
  await memberContext.setOffline(false);
  await expect(member.getByText('实时连接已开启', { exact: true })).toBeVisible();
  await expect(member.getByRole('combobox', { name: 'Project', exact: true })).toContainText('Offline update project');

  await member.getByRole('button', { name: '取消', exact: true }).click();
  await member.getByRole('tab', { name: '历史运行与兼容操作', exact: true }).click();
  await member.getByLabel('任务指令').fill('Verify reviewed team memory and output.');
  await member.getByRole('button', { name: '启动 Run', exact: true }).click();
  await expect(member.locator('.artifact-list')).toContainText('memory=true');
  await expect(member.locator('.event-list')).toContainText('团队记忆注入');
  await screenshot(member, '17-run-artifact-memory-injection');
  await member.getByLabel('任务指令').fill('SLOW_RUN');
  await member.getByRole('button', { name: '启动 Run', exact: true }).click();
  await expect(member.getByRole('button', { name: '停止 Run', exact: true })).toBeVisible();
  await member.getByRole('button', { name: '停止 Run', exact: true }).click();
  await expect(member.locator('.event-list')).toContainText('Run stopped by Operator');
  await screenshot(member, '18-stopped-run');

  expect(pageErrors).toEqual([]);
  const nextDevelopmentState = await readFile(developmentState).catch((error) => {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  });
  expect(nextDevelopmentState).toEqual(originalDevelopmentState);
  await writeFile(path.join(outputRoot, 'result.json'), JSON.stringify({
    status: 'passed',
    baseUrl,
    workspaceName,
    checks: ['registration', 'login', 'workspace isolation and switching',
      'agent/project/topic creation', 'invitation', 'handoff',
      'MCP approval permissions and execution', 'memory review and publication',
      'automatic artifact and memory injection', 'run stop', 'agent editing', 'invitation revocation', 'offline input preservation', 'development state unchanged'],
    pageErrors,
  }, null, 2));
  console.log('[ui-acceptance] PASS');
  console.log(`[ui-acceptance] evidence: ${outputRoot}`);
  console.log(
    '[ui-acceptance] checks: member cannot approve; owner approves; tools/call result is visible; memory review is closed',
  );
} catch (error) {
  await Promise.allSettled(pages.map((page, index) => screenshot(page, `failure-${index + 1}`)));
  await mkdir(outputRoot, { recursive: true });
  await writeFile(path.join(outputRoot, 'result.json'), JSON.stringify({ status: 'failed', error: String(error), pageErrors }, null, 2));
  console.error(`[ui-acceptance] failure evidence: ${outputRoot}`);
  throw error;
} finally {
  await browser?.close();
  await services?.stop();
}
