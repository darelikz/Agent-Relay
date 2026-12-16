# Agent Relay 文档

[项目主页](../README.md) · [中文主页](../README.zh-CN.md) · [GitHub](https://github.com/darelikz/Agent-Relay) · [已发布的 CSDN 开发记录](https://blog.csdn.net/dare_kz/article/details/172501320)

Agent Relay 是可信团队使用的实验性单机应用。先按快速使用文档创建自己的账号，再配置服务宿主机的真实 Agent CLI。当前没有默认账号、模拟入口或公网托管保证。

## 开始使用

| 文档 | 内容 |
| --- | --- |
| [快速使用](QUICKSTART.md) | 安装、注册、创建团队、配置 CLI、多人共享 Topic |
| [环境与模型配置](CONFIGURATION.md) | 唯一模板 `.env.example`、端口、来源、数据目录和 CLI 认证 |
| [真实协作手册](DEMO.md) | 成员协作、排队、停止、工具审批和记忆审核 |
| [部署与备份](DEPLOYMENT.md) | 原生启动、容器配置、状态备份与恢复；未验收项单列 |

## 架构与执行链路

| 文档 | 内容 |
| --- | --- |
| [当前架构](ARCHITECTURE.md) | 模块职责、三张技术图、队列、上下文、存储和安全边界 |
| [Runtime](RUNTIME.md) | 四种 CLI Adapter、执行输入、真实验收状态与历史接口 |
| [实时同步](REALTIME.md) | Workspace SSE 通知和授权状态刷新 |
| [持久化](PERSISTENCE.md) | 单进程 JSON、状态事务、锁、备份和恢复 |
| [MCP 工具调用](MCP_TOOL_CALL.md) | stdio 发现、人工请求、管理员审批和执行回写 |
| [AgentScope 评估](AGENTSCOPE_EVALUATION.md) | 可选 worker 的收益、成本和试验条件；尚未实施 |

### 系统架构

![当前实现：多人工作台、授权 API、Topic 队列、上下文构建、CLI、状态提交与实时刷新](media/architecture.png)

[可缩放 SVG](media/architecture.svg)

### 共享对话时序

![共享请求从提交、持久化、执行到授权状态刷新的时序](media/shared-conversation-flow.png)

[可缩放 SVG](media/shared-conversation-flow.svg)。纵向表示调用顺序，不表示实际耗时。每 Topic 同时最多一个活动请求，正文更新会重复触发提交和刷新。

### 团队记忆流程

![成员提交草稿，管理员批准或拒绝，已发布内容按策略选入后续请求](media/team-memory-flow.png)

[可缩放 SVG](media/team-memory-flow.svg)。只有已发布且符合策略的记忆会进入执行输入；当前没有语义检索或自动发布。

三张图来自代码分析，不是新的运行验收。PNG/SVG 独立保存在 `docs/media`，不依赖博客副本；图的来源与实测素材说明见 [media/README.md](media/README.md)。

## 开发、验收与发布

| 文档 | 内容 |
| --- | --- |
| [贡献指南](../CONTRIBUTING.md) | 源码目录、API、事件、Runtime Adapter 和 PR 约定 |
| [测试指南](../TESTING.md) | 单元、工具、隔离 E2E、真实 CLI 与干净安装检查 |
| [验收证据](EVIDENCE.md) | 本地成功、失败和缺失证据，区分 fixture 与真实模型 |
| [安全边界](SECURITY.md) | 账号、Workspace、宿主机 CLI/MCP 和凭据限制 |
| [发布检查](PUBLICATION.md) | 公开源码选择与 Alpha/生产验收门槛 |
| [隐私检查范围](PUBLIC_PRIVACY.md) | 文件、媒体元数据和人工复核范围 |
| [路线图](ROADMAP.md) | 已有能力、后续开发和生产门槛 |

博客在 CSDN 单独维护，仓库只保留文章链接，不保留 `docs/blog` 的 Markdown、排版 HTML 或发布素材清单。
