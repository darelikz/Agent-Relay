# Agent Relay 界面说明

本文说明当前 Web Console 的信息架构、主要操作路径和验收方式。2026-12-15更新：正常工作台以双方共享对话为中心，资源和团队管理拆成独立页面，不以Handoff为前提，不是完整商业化后台。

## 多页面导航

资源管理：`#/resources/agents`（Agent配置）、`#/resources/projects`（项目管理）、`#/resources/capabilities`（能力管理）、`#/resources/tools`（工具调用）。成员与权限：`#/members/people`（名册）、`#/members/invites`（邀请）、`#/members/audit`（审计）。点击子导航链接独立切换，支持前进/后退，资源页内切换保留表单草稿。进入Workspace仍需明确选择团队，地址不代替权限。

团队控制台固定视口、顶部导航常驻，当前页自己滚动，不串联无关表单。桌面Agent表单与列表并列；窄屏仅在当前Agent页面内上下排列。原大段创建Workspace移到账号首页。聊天与记忆维持单屏布局，手机侧栏可收起。

## 1. 界面结构

### 登录页

登录页采用双栏布局：

- 左侧说明 Agent Relay 的定位：Workspace 隔离、异构 Runtime、协作接力。
- 右侧提供登录 / 注册切换、邮箱密码表单和邀请码输入。
- 有邀请码时，可以通过 `?invite=<token>` 自动带入并默认切到注册。

### 账号首页

登录后先进入账号首页，不自动进入任何 Workspace：

1. **当前账号**：显示姓名、邮箱和退出入口，明确“我是谁”。
2. **我的 Workspace**：列出当前账号可访问的 Workspace 和对应角色；点击“进入 Workspace”后才进入团队现场。
3. **创建 Workspace**：用于还没有 Workspace 的账号；创建者成为 Owner。
4. **角色边界说明**：当前没有平台级管理员账号。Owner / Admin 是 Workspace 内的管理角色；成员、Project、Agent Profile 和 Team Memory 都必须进入对应 Workspace 后管理。

### Workspace 总览

进入 Workspace 后默认停留在总览：

1. 第一主动作是**创建 Agent Profile**。这是进入 Workspace 后最关键的对象，不要求先创建 Project 或 Capability。
2. 显示当前 Workspace 的 Agent Profile、Topic、Project、成员和 Team Memory 数量。
3. Owner / Admin 可以从这里进入“资源管理”和“成员与权限”。
4. 所有成员都可以进入“工作台”处理 Topic。
5. 页面明确提示产品使用链路：Workspace → Agent → Topic；Project 只是 Topic 的业务归类。

### 主工作台

登录后的主界面分为四个区域：

1. **左侧导航**
   - 显示当前 Workspace、当前账号在该 Workspace 的角色
   - 返回账号首页
   - 先选择当前 Workspace 内的 Agent，再选择 Project
   - 查看当前 Project 的 Topic 列表
   - 创建 Topic
   - 退出登录
2. **顶部状态栏**
   - 显示当前 Workspace、当前用户邮箱和 Workspace 角色
   - 切换“总览 / 工作台 / 资源管理 / 成员与权限”
   - 显示实时连接状态
3. **主内容区**
   - 总览：Workspace 资源概况和管理入口
   - 工作台：共享对话、团队记忆、历史运行与兼容操作三个独立页签
   - 资源管理：Agent Profile、Agent 列表、Project、Capability
   - 成员与权限：Workspace、成员角色、邀请
4. **右侧摘要区（工作台隐藏）**
   - 当前协作上下文
   - 权限说明或邀请操作
   - Workspace 最新团队记忆

## 2. 视觉层级

工作台优先呈现对话：外框使用100dvh，消息区独立滚动，底部输入框始终可见；不把消息、记忆和摘要串成长页面。选择Topic会进入共享对话。桌面左侧为220px导航；760px以下导航收进“会话列表”。聊天、记忆与历史兼容各自占一个页签，切换页签保留本地聊天草稿和原有记忆审核能力。右侧摘要不占聊天横向空间。

### 设计方向

共享工作台采用白色/中性灰、系统无衬线字体、蓝色发送动作与青绿色状态，紧凑分隔而非大卡片。`styles/conversation.css`在基础样式之后加载，只覆盖工作台，不扩大为全站主题重构。登录、账号、资源与成员管理仍保留早期Organic样式；下面是这些历史页面的设计约定，不再作为聊天的规范。

具体设计约定：

1. **色板**：sand `#E8DCC7`、oat `#D4B895`、sage `#8B9D83`、moss `#606C38`、clay `#B08B6E`、terracotta `#C66B3D`、ochre `#C08E3A`。
2. **字体**：Fraunces 及 humanist serif fallback，用于建立工作台的品牌感。
3. **结构**：16–32px 圆角、卡片分组、细腻颗粒纹理，避免硬朗后台和终端风格。
4. **动效**：Topic Hero 使用 500ms 呼吸动效，并尊重 `prefers-reduced-motion`。
5. **记忆点**：事件流采用左侧竖线和节点的“接力时间线”，让用户能直观看到 Agent 执行、团队观察和 Handoff 交接。

### 设计边界

- 不使用伪造数据填充界面；空状态明确说明当前没有内容。
- 标准动作使用普通文案，例如登录、注册、保存、创建，不做主题化文案。
- Agent-Relay 目前是独立 React/Vite 子项目，未接入 LobeHub `@lobehub/ui` 主题系统；因此 Organic anchor 的独立色板在 `styles.css` 中声明，并带有静态检查豁免说明。
- 交互控件保持至少 44px 高度，焦点态可见，布局在 1280 / 1120 / 960 / 720px 断点下折叠。

## 3. 核心操作路径

### 创建 Agent

1. 登录后在账号首页选择一个 Workspace 并进入。
2. 在 Workspace 总览点击“创建 Agent Profile”。
3. 填写基础信息：名称、模型、描述、记忆范围和 Prompt。
4. 需要增强能力时，再展开“高级配置”，绑定 Plugin / Skill / MCP；第一次创建时可以不绑定。
5. 创建后，在“Agent 列表”点击“使用 Agent”，该 Agent 会成为左侧当前选中的 Agent。

### 创建 Project 和 Capability

1. 进入“资源管理”。
2. 创建 Project，例如“客户交付”。Project 用于归类 Topic，不是创建 Agent 的前置条件。
3. 注册 Capability。Skill 可以填写使用说明；MCP 可以填写 stdio 启动命令和参数，例如 `npx` + `-y @modelcontextprotocol/server-filesystem /tmp`。Capability 可以在创建 Agent 时绑定，也可以之后再扩展。
4. Owner / Admin 在 MCP Capability 上点击“发现工具”，界面会显示该 MCP Server 返回的工具名称和描述。

### 创建协作任务

1. 登录后从账号首页进入 Workspace。
2. 在左侧先选择 Agent，再选择 Project。
3. 填写 Topic 名称并创建。
4. 当前用户成为 Operator，其他 Workspace 成员可作为 Observer。

### 启动和观察 Agent

1. Operator 在工作台填写任务指令。
2. 选择 Runtime：Codex、OpenCode、Claude Code 或 CodeBuddy。
3. 启动 Run。
4. 如果 Agent 绑定了 Plugin / Skill / MCP，事件流会先出现 `capability_activated`，列出本次注入的能力。
5. 事件流会展示 Agent 输出和接力记录；Run 完成后可查看 Artifact。

说明：当前 `capability_activated` 表示能力清单已注入 Runtime Prompt；MCP 已支持工具发现，但工具调用、审批和结果回写还没有完成。

已通过本地端到端验证：`node --import tsx scripts/verify-capability-injection.mjs` 会使用临时状态文件和 fake Codex CLI，验证 Skill 绑定会注入 Run 并产生 `capability_activated` 事件。真实模型行为仍需在真实环境复验。

已通过 MCP 发现验证：`node --import tsx scripts/verify-mcp-discovery.mjs` 会使用临时状态文件和 fake stdio MCP Server，验证 Owner 可发现工具、Member 被拒绝、工具清单会持久化。

### 转交接力

1. Operator 选择可转交成员。
2. 点击“转交 Topic”。
3. 被转交成员登录后看到“接受 Handoff”。
4. 接受后成为新的 Operator，可以继续启动 Run。

### 保存团队记忆

1. 点击工作台顶部“团队记忆”页签，填写标题和内容，提交草稿。
2. Owner/Admin审核后发布；Member可提交但不能发布，Viewer只读。
3. 返回“共享对话”继续聊天，不必穿过记忆表单。旧Run与Handoff在“历史运行与兼容操作”页签，不限制正常聊天发送。

## 4. 本地验收

### 启动

```bash
cd /path/to/Agent-Relay
pnpm dev
```

打开：

```text
http://localhost:5173
```

### 检查点

1. 登录页左右布局是否正常，窄屏是否可读。
2. 登录后是否先看到账号首页，并能看到当前账号姓名和邮箱。
3. 账号首页是否只显示 Workspace，不提前显示 Project、Agent 或 Team Memory。
4. 进入 Workspace 后是否默认停在总览，并显示资源数量。
5. 左侧是否显示当前 Workspace 与角色，并能返回账号首页。
6. 顶部是否显示账号邮箱、Workspace 角色和实时连接状态。
7. Workspace 总览的主动作是否是“创建 Agent Profile”，资源管理页是否先显示 Agent 表单和 Agent 列表。
8. 创建 Agent 后能否在“Agent 列表”看到模型、记忆范围和绑定能力数量，并点击“使用 Agent”。
9. 创建一个绑定 Skill 或 MCP 的 Agent，再创建 Topic 并启动 Run。
10. 事件流是否出现 `capability_activated`，内容是否包含绑定的能力名称。
11. MCP Capability 点击“发现工具”后，是否显示工具名称和描述；Member 是否看不到管理入口。
12. 事件流是否有输出，Artifact 是否有结果。
13. Handoff 后目标成员能否接受并接手。
14. 成员角色调整和邀请链接是否能用。
15. 960px、720px、390px 宽度下是否没有横向溢出。

### 截图脚本

构建后可以生成演示截图：

```bash
cd /path/to/Agent-Relay
../node_modules/.bin/vite build apps/web
node scripts/capture-ui.mjs
```

输出目录：

```text
docs/ui-captures/
```

脚本会 mock 登录和一组演示数据，用于快速检查视觉布局；它不能替代真实 API 的端到端验收。

当前在 macOS 沙箱中运行该脚本会被 Chromium Mach 端口权限拦截，因此尚未取得真实渲染截图。需要在本机终端直接运行上述命令；如果系统弹出浏览器权限确认，允许后才会生成截图。

### 已完成的静态与构建验证

```bash
cd /path/to/Agent-Relay
../node_modules/.bin/tsc --project apps/web/tsconfig.json
../node_modules/.bin/vite build apps/web
cd ..
node .agents/skills/lobe-design/scripts/lint-lobe.mjs Agent-Relay/apps/web/src
node .agents/skills/lobe-design/scripts/check-detail.mjs Agent-Relay/apps/web/src
```

验证结果：

- TypeScript：通过。
- Vite production build：通过。
- lobe-design lint：0 FAIL，1 WARN。WARN 是 Organic 呼吸动效 500ms，属于 `frontend-design` 允许范围的上限。
- lobe-design detail check：0 FAIL，0 WARN。
- 真实浏览器截图：未取得，原因是 macOS 沙箱权限，不能视为视觉验收完成。
