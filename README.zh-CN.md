<p align="center">
  <img src="logo.svg" alt="Agent Relay 标志" width="104" height="104">
</p>

<h1 align="center">Agent Relay</h1>

<p align="center">多人共享 AI 对话与经过审核的团队记忆</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-22a06b?style=flat-square" alt="MIT 许可证"></a>
  <a href="package.json"><img src="https://img.shields.io/badge/Node.js-%3E%3D22.15.1-339933?style=flat-square" alt="Node.js 22.15.1 或更高版本"></a>
  <a href="package.json"><img src="https://img.shields.io/badge/pnpm-10.29.3-f69220?style=flat-square" alt="pnpm 10.29.3"></a>
  <a href="docs/ROADMAP.md"><img src="https://img.shields.io/badge/status-experimental_alpha-d9534f?style=flat-square" alt="实验性 Alpha"></a>
</p>

<p align="center">
  <a href="README.md">English</a> ·
  <a href="docs/README.md">文档索引</a> ·
  <a href="docs/QUICKSTART.md">快速使用</a> ·
  <a href="docs/ARCHITECTURE.md">系统架构</a> ·
  <a href="https://blog.csdn.net/dare_kz/article/details/172501320">CSDN 博客</a>
</p>

团队成员分别登录，进入同一个 Topic，看到同一份消息和助手回复，接着其他成员的问题继续提问。Agent Relay 保留每条消息的作者，按顺序执行请求，把成功历史和已审核记忆补入真实 Agent CLI 的输入。

> [!WARNING]
> 实验性 Alpha，仅用于单机可信团队。Agent CLI 与获批的 stdio MCP 在 API 宿主机执行，没有沙箱，成员共用宿主机凭据。不要开放给不可信公网用户。当前界面为中文。

![团队成员共享真实 Agent 对话，图中为两个独立账号的验收示例](docs/media/shared-chat.png)

[功能概览](#功能概览) · [快速开始](#快速开始) · [系统架构](#系统架构) · [Runtime 接入](#runtime-接入) · [视频演示](#视频演示) · [项目文档](#项目文档) · [开发](#开发) · [验收状态](#验收状态)

## 功能概览

| 能力 | 当前行为 |
| --- | --- |
| 共享对话 | 多名成员共用 Topic，每条消息保留作者 |
| 请求队列 | 同 Topic 一个活动请求；撤回自己的待执行消息、作者或管理员停止、显式继续 |
| 连续上下文 | 每轮独立启动 CLI，由应用组装有限的成功历史 |
| 团队记忆 | 成员草稿、Owner/Admin 审核、搜索筛选、已发布内容按策略注入 |
| 团队权限 | Workspace、邀请和 Owner/Admin/Member/Viewer 四种角色，Viewer 只读 |
| Agent 配置 | 可编辑配置、模型、六种创建预设以及 Skill/MCP 绑定 |
| 工具审批 | stdio MCP 发现、人工请求、管理员审批、执行与结果记录 |
| 工作台 | 输入框固定可见，资源管理与团队管理使用独立页面 |

没有默认账号、预置任务或模拟回复。共享文件、在场状态、语义记忆检索、Topic 归档、沙箱和多实例存储尚未实现。历史 Run/Handoff 接口保留兼容，共享聊天不需要先申请操作权。

## 快速开始

需要 Node.js >=22.15.1 和 pnpm 10.29.3：

```bash
git clone https://github.com/darelikz/Agent-Relay.git
cd Agent-Relay
cp .env.example .env
pnpm install --frozen-lockfile
pnpm dev
```

已有 `.env` 时跳过复制步骤，不要覆盖。`.env.example` 是唯一模板；启动读取根目录 `.env`，终端环境变量优先。

打开 [http://localhost:5173](http://localhost:5173)，注册自己的账号并创建 Workspace。创建 Agent、Project 和 Topic，选择已安装、已认证的 Runtime 后发送消息。邀请同事，或把已注册账号加入团队；每位成员使用独立的浏览器会话。

注册和团队配置不需要大模型凭据。真实回复需要 API 宿主机上有可用 CLI。模型 Key、供应商 URL 和认证由 CLI 管理，应用没有通用供应商 `API_KEY`；模型填 `default` 时使用 CLI 默认值。

[从创建账号开始的指南](docs/QUICKSTART.md) · [配置说明](docs/CONFIGURATION.md) · [完整协作手册](docs/DEMO.md)

原生构建部署由 API 同时提供前端：

```bash
pnpm build
AGENT_RELAY_ALLOWED_ORIGINS=http://127.0.0.1:3011 pnpm start
```

访问 [http://127.0.0.1:3011](http://127.0.0.1:3011)。仓库提供 Docker 配置，但镜像启动与持久卷恢复尚未完成验收。详见 [部署与备份](docs/DEPLOYMENT.md)。

## 系统架构

```text
成员独立登录 -> 授权 API -> Topic FIFO 队列
  -> 成功历史 + Agent 配置 + 已审核记忆
  -> Runtime Adapter -> 宿主机 CLI -> 状态持久化
  -> Workspace SSE 通知 -> 浏览器读取授权状态
```

![当前实现架构：工作台、授权、队列、上下文、CLI、状态提交与刷新](docs/media/architecture.png)

[完整架构说明](docs/ARCHITECTURE.md) · [架构 SVG](docs/media/architecture.svg)

### 共享对话时序

同一 Topic 每次只运行一个请求。SSE 只发变更通知，不直接发正文；浏览器随后读取授权状态。每轮独立执行 CLI，由应用补入有限的成功历史。

![共享请求的提交、持久化、执行与授权刷新时序](docs/media/shared-conversation-flow.png)

[时序 SVG](docs/media/shared-conversation-flow.svg)

### 团队记忆流程

成员提交草稿，Owner/Admin 批准或拒绝。后续请求只选择已发布且符合 Agent 策略的记忆，当前使用规则筛选，没有语义检索。

![团队记忆的草稿、人工审核、策略筛选与执行输入](docs/media/team-memory-flow.png)

[记忆流程 SVG](docs/media/team-memory-flow.svg)

三张图独立保存在 `docs/media`，说明当前实现，不是新增运行验收。当前没有外部数据库、外部持久队列或独立 Local Bridge 服务。

## Runtime 接入

| Runtime | 宿主机命令 | 真实验收 |
| --- | --- | --- |
| OpenCode | `opencode` | 双独立浏览器聊天和新 Topic 记忆复用已在本地通过 |
| Codex | `codex` | 有历史顺序成功，最近共享聊天在时限内没有返回正文 |
| Claude Code | `claude` | 有适配器，测试环境认证失败 |
| CodeBuddy | `codebuddy` | 有适配器，真实模型执行尚未验收 |

先配置一种 Runtime，不需要四种都安装。版本探测成功不代表认证或模型调用可用。[Runtime 说明](docs/RUNTIME.md) · [验收证据](docs/EVIDENCE.md)

AgentScope 是可选接入方案，尚未实现。当前建议保留多人协作层，在 Adapter 后试验：[AgentScope 评估](docs/AGENTSCOPE_EVALUATION.md)。

## 视频演示

**协作工作，约 72 秒。** 两个独立登录账号演示共享消息、作者归属、顺序执行与连续上下文。

https://github.com/user-attachments/assets/cc674691-e31b-4132-ac67-5dab152d8105

[下载协作工作 MP4](docs/media/collaboration.zh-CN.mp4)

**团队记忆，约 99 秒。** 成员提交、管理员审核、新 Topic 中的真实模型复用。

https://github.com/user-attachments/assets/d46a7596-eb20-4fa4-a20d-1afc46056053

[下载团队记忆 MP4](docs/media/team-memory.zh-CN.mp4)

两支视频带中文字幕和解说，剪辑放慢操作以便看清；视频时长不代表模型耗时。双账号是实测数量，不是产品参与人数上限，也不证明更大团队容量。[素材来源](docs/media/README.md) · [已发布的开发博客](https://blog.csdn.net/dare_kz/article/details/172501320)

## 项目文档

[文档索引与三张技术图](docs/README.md)

| 文档 | 内容 |
| --- | --- |
| [快速使用](docs/QUICKSTART.md) / [配置](docs/CONFIGURATION.md) | 安装、注册、CLI 配置和多人协作 |
| [架构](docs/ARCHITECTURE.md) | 模块、请求时序、记忆流程与边界 |
| [部署](docs/DEPLOYMENT.md) / [持久化](docs/PERSISTENCE.md) | 原生启动、JSON 存储、备份与恢复 |
| [实时同步](docs/REALTIME.md) / [MCP](docs/MCP_TOOL_CALL.md) | 授权状态刷新与 stdio 工具审批执行 |
| [证据](docs/EVIDENCE.md) / [测试](TESTING.md) | 本地结果、失败、fixture 与可复现检查 |
| [路线图](docs/ROADMAP.md) / [发布检查](docs/PUBLICATION.md) | 后续开发与源码、正式版本的验收门槛 |

博客在 CSDN 独立维护，仓库只保留链接，不保留重复文章与排版 HTML。

## 开发

| 目录 | 职责 |
| --- | --- |
| `apps/web` | React、Vite、TypeScript 工作台 |
| `apps/server` | Node HTTP API、授权、队列与状态 |
| `packages/core` | 共享类型、模板与 Runtime 接口 |
| `packages/runtime-shell` | CLI 子进程生命周期 |
| `adapters` | CLI 命令和输出适配 |
| `scripts` | 开发、构建、备份与隔离验收 |

```bash
pnpm test
pnpm test:tooling
pnpm typecheck
pnpm build
pnpm build:server
pnpm verify:publication
```

浏览器验收先用 `pnpm exec playwright install chromium` 安装 Chromium，再按 [TESTING.md](TESTING.md) 选择相关检查。真实 CLI/MCP 验收需显式运行，可能消耗模型额度。

## 验收状态

本地单元、API 和 UI 检查覆盖注册、角色、团队隔离、请求生命周期、邀请、MCP 审批与记忆审核。真实 OpenCode 验收覆盖两个独立浏览器和新 Topic 记忆复用。三人以上并发、持续负载、Docker 持久化、TLS 部署和远程 CI 证据仍需补齐。

这些是本地结果，不是生产认证。[验收证据](docs/EVIDENCE.md) 分别记录成功、失败和缺口；公开源码不等于发布受支持的正式版本。

## 贡献与安全

欢迎提交修复、测试、范围明确的功能和文档。先读 [贡献指南](CONTRIBUTING.md)，保留现有质量检查。非敏感问题可通过 [GitHub Issues](https://github.com/darelikz/Agent-Relay/issues) 提交，不要附凭据、私人数据或原始录屏。漏洞报告遵循 [SECURITY.md](SECURITY.md)，执行边界见 [安全说明](docs/SECURITY.md)。

## 许可证

[MIT](LICENSE)。依赖保留各自许可证，详见 [第三方说明](THIRD_PARTY_NOTICES.md)。
