# AgentScope 接入评估

评估日期：2026-12-16。本文是接入建议，没有重写应用，也没有添加 AgentScope Runtime。

## 结论

现阶段不建议用 AgentScope 重写整个 Agent Relay。当前主要任务是多人共享对话、权限、队列、同步与人工审核记忆，这些业务仍需保留。若下一步要做多个 AI Agent 分工、工具循环或模型直连，可以在现有 Runtime Adapter 后做小范围试验。

AgentScope 的多身份 formatter 与本项目有交集，但“多个团队成员在同一 Topic 聊天”和“多个 AI Agent 并行工作”不是同一能力。框架不会自动生成浏览器协作、登录或 Workspace 权限。

## 能得到什么

| 需求 | AgentScope 可提供的基础 | Agent Relay 仍需负责 |
| --- | --- | --- |
| 多成员消息输入 | `Msg`、多身份 formatter | 服务端作者身份、权限、模型消息映射与回归测试 |
| 多 Agent 分工 | Agent 抽象、ReAct、并发与编排示例 | 角色、预算、Topic 队列、输出呈现 |
| 模型和工具 | 模型接口、Toolkit、MCP 客户端 | 凭据、许可、人工审批、执行隔离 |
| Agent 状态 | `StateModule`、Session、JSONSession | Workspace 数据、隔离、迁移、重启与幂等 |
| 记忆 | Agent memory 抽象 | 草稿、审核、发布、范围规则和可见记录 |
| 可观测性 | OpenTelemetry tracing | Request/Run 关联、脱敏、保留期与部署 |

Agent Relay 把成功历史序列化为含 `role`、`author`、`content` 的 JSON lines，再合并到 prompt。AgentScope formatter 值得试验的地方，是用明确的多身份消息构建模型输入。是否改善模型对作者的理解，需要在同一模型、同一材料下比较，不能只凭换框架就认定有效。

官方并发示例使用 Python `asyncio.gather` 调用多个 Agent，支持的是执行编排。团队浏览器同步仍是应用 API、SSE 和授权读取链路。

## 代价与未解决的问题

现有应用是 TypeScript/Node/React，本文核对的 AgentScope 文档是 Python API，要求 Python 3.10+。接入会增加 Python 依赖、worker 生命周期、Node/Python 传输、错误转换、取消和部署检查。

若改为模型直连，还要实现供应商凭据、模型配置与迁移，不能假设继承现有 CLI 认证就能调用。CLI 带来的代码工具、文件操作和供应商行为也不会自动等价迁移。

AgentScope memory/session 不能直接替换团队记忆与应用数据库。MCP stdio 支持不意味着工具有沙箱。AgentScope Runtime 是另一个需单独评估的组件，本文没有验证其部署或隔离能力。

UI 滚动、授权、JSON 单实例存储、多人并发恢复和可信宿主机限制，仍需在 Agent Relay 内解决。Tracing 也可以加到现有系统，不必为此重写应用。

## 建议的接入边界

下面是**尚未实施的方案**。现有四种 CLI Adapter 保留，AgentScope 是可选择的第五条路径。

```mermaid
flowchart LR
    Web[多人工作台] --> API[现有授权 API]
    API --> Queue[现有 Topic 队列]
    Queue --> Input[成功历史与已审核记忆]
    Input --> Adapter[统一 Runtime Adapter]
    Adapter --> CLI[现有四种 CLI]
    Adapter -. 可选试验 .-> Worker[拟新增 AgentScope worker]
    Worker --> Model[模型与工具]
    CLI --> Events[统一事件与正文]
    Worker --> Events
    Events --> Commit[现有状态提交与 SSE]
    Commit --> Web
```

首个试验可使用受控子进程和 JSON 协议，是否采用常驻 HTTP 服务待负载与部署要求确定。应用分配并校验 Workspace、Topic、Request、Run 的关联，不能接受模型提供的身份作为授权依据。

现有 `RuntimeStartInput` 仅传 `prompt/model/cwd`，没有结构化的多人消息字段。要使用 `Msg` 和多身份 formatter，应先演进共享类型，明确作者元数据与历史来源，再扩展 Adapter；不要让 worker 从 prompt 文本反向猜测身份。

worker 只接收本次请求授权后的历史、选中的已发布记忆和工具许可，不直接读取整个 `state.json`。框架短期记忆必须按请求或明确的 Topic 会话隔离，不能叠加一份不受应用约束的全局历史。

## 实验与验收门槛

1. 验证单成员真实回复，映射正文片段、错误和完成事件；非空正文返回后才记成功。
2. 三个独立登录账号 A/B/C 在同 Topic 接续提问，保留作者。比较 CLI 与 AgentScope 输入，检查遗漏、重复与身份混淆。三人验收尚未完成。
3. 两个 Workspace 使用不同测试代号，跨团队、跨 Topic 并发不得互相读到历史或记忆。
4. 仅已发布且符合策略的记忆可注入，用新空 Topic 检查复用；worker 不得自行发布记忆。
5. 验证 queued 取消、running 停止、启动期间停止、超时、异常与 API 重启。停止后不得继续回写或留下子进程。
6. 固定模型、上下文与工具，记录耗时、用量、部署步骤和错误率。模型调用有费用，使用独立测试凭据。
7. 单 Agent 路径可靠后再试验多 Agent 分工。同 Topic 仍限定一个活动请求，内部多 Agent 输出明确归属并限制预算。

以上是待执行清单，不是已通过结果。当前优先级仍是新机器安装、Docker 持久化、并发恢复与三人以上协作验收。

## 官方依据

核对的是以下官方教程，不将示例版本当作最新版本：

- [核心概念：Msg、Agent、formatter、memory](https://doc.agentscope.io/tutorial/quickstart_key_concept.html)
- [安装与 Python 要求](https://doc.agentscope.io/tutorial/quickstart_installation.html)
- [并发 Agent](https://doc.agentscope.io/tutorial/workflow_concurrent_agents.html)
- [状态管理与 Session](https://doc.agentscope.io/tutorial/task_state.html)
- [MCP 客户端](https://doc.agentscope.io/tutorial/task_mcp.html)
- [OpenTelemetry tracing](https://doc.agentscope.io/tutorial/task_tracing.html)
- [模型接口](https://doc.agentscope.io/tutorial/task_model.html)

本项目当前实现见 [ARCHITECTURE.md](ARCHITECTURE.md)，实测结果见 [EVIDENCE.md](EVIDENCE.md)。
