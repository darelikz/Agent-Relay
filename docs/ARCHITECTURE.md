# Agent Relay 当前实现架构

本文按当前共享对话代码编写。成员分别登录，在同一个 Topic 里发送消息，应用按顺序启动真实 Agent CLI。这里的“多人”是团队成员，不表示多个 AI Agent 同时推理。

## 1. 总体架构

![当前实现：浏览器、授权 API、Topic 队列、上下文构建、CLI、状态提交和实时刷新](media/architecture.png)

[可缩放 SVG](media/architecture.svg)。图中的组件都属于当前实现，没有独立 Local Bridge、外部数据库或消息队列服务。

| 组件 | 当前职责 | 主要源码 |
| --- | --- | --- |
| Web Console | 共享聊天、团队记忆、资源与成员管理；各自浏览器保留输入草稿 | [App.tsx](../apps/web/src/App.tsx)、[SharedConversation.tsx](../apps/web/src/components/SharedConversation.tsx) |
| API / 授权 | Session、Workspace 成员与角色检查；过滤状态响应 | [index.ts](../apps/server/src/index.ts)、[authorization.ts](../apps/server/src/authorization.ts) |
| Topic 队列 | 保存作者与请求；顺序执行、取消、停止、继续 | [conversationRoutes.ts](../apps/server/src/conversationRoutes.ts)、[conversation.ts](../apps/server/src/conversation.ts) |
| ConversationService | 获取下一条请求，准备输入，启动 Adapter，消费事件 | [conversationService.ts](../apps/server/src/conversationService.ts) |
| 输入构建 | Agent 配置、成功历史、Skill/MCP 清单、已发布记忆、当前问题 | [capabilityRuntime.ts](../apps/server/src/capabilityRuntime.ts) |
| Runtime Adapter | 将统一 start/stream/stop 接口映射到四种 CLI | [OpenCode Adapter](../adapters/opencode/src/index.ts)、[runtime-shell](../packages/runtime-shell/src/index.ts) |
| 状态与通知 | 串行事务、JSON 保存、Workspace 通知、授权刷新 | [stateCommit.ts](../apps/server/src/stateCommit.ts)、[stateStorage.ts](../apps/server/src/stateStorage.ts)、[eventBus.ts](../apps/server/src/eventBus.ts) |

Web 使用 React、Vite、TypeScript；API 使用 Node 内置 HTTP 服务。CLI 与获批的 stdio MCP 在 API 宿主机执行，继承宿主机环境。当前没有执行沙箱，不能将 Workspace 权限当作文件系统隔离。

## 2. 共享对话执行与同步

![共享对话请求从提交、入队、执行到各端刷新的时序](media/shared-conversation-flow.png)

[可缩放 SVG](media/shared-conversation-flow.svg)。浏览器代表每个独立登录成员。纵向表示调用顺序，不表示耗时比例；正文片段的提交与刷新会重复发生。

1. `POST /api/conversation/send` 校验 Session、Workspace 成员、角色与 Topic 归属。Owner、Admin、Member 可发送，Viewer 只读。
2. 保存用户原文、作者、空助手消息和 `queued` 请求，提交成功后触发执行。接口返回“已入队”，不保证模型已开始。
3. 同一 Topic 最多一个活动请求。轮到请求时再次检查作者权限，然后组装成功历史、Agent 配置和已发布记忆，提交 `running` 状态。
4. Adapter 启动一次宿主机 CLI。正文与日志经解析后更新 Message、Run 和 Event；每轮独立执行，不使用 CLI 原生会话恢复。
5. 持久化成功后向所属 Workspace 广播 `state-updated`。SSE 不携带业务正文，浏览器再请求 `GET /api/state?workspaceId=…` 获取授权状态。
6. CLI 完成后提交终态，再检查下一条请求。退出码为 0 且存在非空助手正文，才记为成功。

| 项目 | 当前规则 |
| --- | --- |
| 请求身份 | 作者由服务端 Session 决定；保留独立 Message 作者 |
| 重复提交 | `userId + clientId` 幂等；同标识对应不同 Topic、Runtime 或原文则冲突 |
| 待执行容量 | 每 Topic 最多 30 条 queued 请求 |
| 共享历史 | 仅当前请求之前、同 Topic 的成功轮次；最多 20 轮、24,000 字符预算 |
| 排队消息 | 不提前进入正在运行请求的输入 |
| 撤回 | 成员只能撤回自己的待执行请求 |
| 停止 | 作者或 Owner/Admin 停止当前请求，同时暂停队列 |
| 继续 | 有发送权限的成员调用 resume 后继续暂停队列 |
| 重启 | 运行请求记为失败；有运行或待执行请求的 Topic 暂停，不静默重放 |

这是应用内队列，不是外部队列的可靠投递承诺。不同 Topic 可以各自执行，但没有验证持续并发容量，也没有多实例协调。

## 3. 团队记忆审核与复用

![成员提交记忆，管理员审核，再按策略选入后续请求](media/team-memory-flow.png)

[可缩放 SVG](media/team-memory-flow.svg)。记忆保存、发布和模型复用是三个不同步骤。

成员在 `POST /api/memory` 提交标题、内容、标签、来源 Topic 和范围。Owner/Admin 通过 `POST /api/memory/review` 批准或拒绝。只有 `published` 记忆可被构建器选中，草稿和拒绝记录不会注入。

选择发生在请求开始时：先限定 Agent 的 Workspace，再应用 `memoryPolicy`，按创建时间与 ID 排序，最多选 20 条。这是规则筛选，不是语义检索。

| Agent 记忆策略 | 当前选取行为 |
| --- | --- |
| `workspace` | 仅本 Workspace 的 workspace 范围记忆 |
| `project` | 本 Workspace 的 workspace 范围记忆，以及当前 Project 的 project 范围记忆 |
| `topic` | 进一步限定来源 Topic；project 范围还需匹配 Project |

范围限定模型复用，不是同 Workspace 成员之间的保密边界。记忆与配置、成功历史、能力清单、当前问题在构建器中合并为 prompt，再交给 CLI；CLI 不直接读取整个记忆库。

检验复用需另建没有历史的 Topic，提问不附记忆中的测试代号，再核对真实模型回复。仅看到记忆列表同步，不能证明模型使用了记忆。目前没有自动发布、语义检索、编辑、删除、撤销发布或版本历史。

## 4. 数据与持久化

| 对象 | 作用 |
| --- | --- |
| User / Session / Membership | 登录身份、会话与 Workspace 角色 |
| Workspace / Project / Topic | 团队、项目归类与共享对话 |
| AgentProfile / Capability | 提示词、模型、记忆策略与 Skill/MCP 绑定 |
| Message / ConversationRequest | 原文、作者、助手正文、排队与执行状态 |
| Run / Event / Artifact | 执行身份、状态、过程日志与输出摘要 |
| MemoryItem / Audit | 审核后的团队经验与管理记录 |

`StateStore` 串行处理状态事务；先写权限为 `0600` 的临时文件，再替换 `state.json`，成功后更新内存状态并发布通知。启动有数据文件锁，避免两个实例同时写同一份状态。

默认数据在 `.data/state.json`，可通过配置修改。整份 JSON 不是数据库；原子替换也不等于经过断电测试的持久性保证。备份与恢复见 [DEPLOYMENT.md](DEPLOYMENT.md)。

## 5. 能力、兼容与安全

Skill 指令和绑定 MCP 的工具清单会进入输入。MCP 支持 stdio 工具发现、人工请求、管理员审批、执行 `tools/call` 和结果回写；模型自动函数调用、HTTP transport、连接池未实现。

历史 Run/Handoff 接口保留兼容。当前聊天发送不要求获得 Operator 或接受 Handoff；旧交接状态不是现在多人聊天的权限模型。Plugin 历史记录保留，但新注册、绑定和执行不支持。Local Bridge 与 Plugin Registry 未实现。

密码使用加盐 scrypt，Session Token 在服务端保存哈希；Cookie 使用 HttpOnly 和 SameSite=Lax。Workspace 身份由服务端成员名册验证，前端 ID 仅用于选择资源。尚无邮箱验证、密码找回或生产级公网托管验收。

成员共用宿主机 CLI 凭据与文件权限，提示词约束不能替代沙箱。仅适合可信团队、受控机器和私有网络；完整边界见 [SECURITY.md](SECURITY.md)。

## 6. AgentScope 与图的依据

建议保留协作层，在 Runtime Adapter 后试验独立 AgentScope worker，而不是将整个应用重写。worker **尚未实施**，收益、成本、消息映射与验收条件见 [AGENTSCOPE_EVALUATION.md](AGENTSCOPE_EVALUATION.md)。

三张图依据公开源码提交 `577e67ecde601a557fa5e2ee1bd3e3fc3aa3b519` 绘制，后续代码变化需同步更新。PNG/SVG 是发布素材，不是新增运行验收证据；已有实测边界见 [EVIDENCE.md](EVIDENCE.md)。
