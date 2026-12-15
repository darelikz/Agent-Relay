# Agent Relay 架构设计

## 1. 设计原则

Agent Relay 是 Agent 任务的团队值班室，围绕执行、观察和交接组织工作。它要同时解决三件事：

1. **团队怎么一起看 Agent 干活**
2. **Agent 能力怎么配置、扩展和复用**
3. **多人怎么接力，团队经验怎么沉淀**

因此架构分四层：

```text
Collaboration Layer
Agent Layer
Capability Layer
Runtime Layer
```

## 2. 顶层架构

以下为目标分层，非全部已实施。当前 API 直接启动 CLI；Local Bridge 和 Plugin Registry 未实现。

```mermaid
flowchart TB
    subgraph Collaboration[Collaboration Layer]
        direction LR
        Workspace[Workspace]
        Topic[Topic]
        Event[Event Stream]
        Handoff[Handoff]
    end

    subgraph Agent[Agent Layer]
        direction LR
        Profile[Agent Profile]
        Prompt[Prompt / Persona]
        Model[Model Config]
        ToolPolicy[Tool Policy]
        MemoryPolicy[Memory Policy]
    end

    subgraph Capability[Capability Layer]
        direction LR
        Plugin[Plugin Registry]
        Skill[Skill Registry]
        MCP[MCP Connector]
        Permission[Permission Model]
    end

    subgraph Runtime[Runtime Layer]
        direction LR
        Bridge[Local Bridge]
        Adapters[Runtime Adapters]
        CLI[CLI Agents]
    end

    Collaboration --> Agent
    Agent --> Capability
    Agent --> Runtime
    Runtime --> Collaboration
```

## 3. 分层说明

| 层 | 负责什么 | 不负责什么 |
| --- | --- | --- |
| Collaboration Layer | Workspace、Topic、Event、Handoff、权限和租户隔离 | 不负责模型调用和工具实现 |
| Agent Layer | Agent Profile、提示词、模型配置、能力绑定、记忆策略 | 不负责具体执行 |
| Capability Layer | Skill、MCP、能力注册；Plugin Registry 为规划 | 不负责任务现场 |
| Runtime Layer | CLI Runtime、执行适配器、事件上报；Local Bridge 为规划 | 不负责业务语义 |

## 4. 关键组件

### 4.1 Web Console

团队用户的主要入口，包含：

- Workspace
- Project
- Agent
- Topic
- Memory
- Capability（Skill / MCP）
- Member
- Audit

### 4.2 API Server

负责：

- 认证与授权
- Workspace 隔离：按服务端 Membership 名册过滤返回数据，前端传入的 Workspace ID 不作为身份证明
- Topic 创建与任务现场；完成/归档未实现
- Agent Profile 管理
- Skill/MCP 注册与绑定
- Event Stream 写入
- Handoff 状态机
- Memory 读写

### 4.3 Local Bridge

[计划中，未实现] 独立设备代理。当前 API 内 runtime-shell 直接执行，Artifact 仅为输出文本摘要。

运行在用户本机或团队服务器上的代理进程，负责：

- 接入 Codex / OpenCode / Claude Code / CodeBuddy
- 执行 Agent Runtime
- 上报执行事件
- 上传 Artifact
- 维护本地文件映射

### 4.4 Runtime Adapter

统一 Runtime 接入接口：

```ts
interface RuntimeAdapter {
  name: RuntimeName;
  start(input: RuntimeStartInput): Promise<RuntimeHandle>;
}
interface RuntimeHandle {
  runId: string;
  stream(): AsyncGenerator<RuntimeEvent, void, void>;
  stop(): Promise<void>;
}
```

已实现四个 Adapter；真实 Codex/OpenCode 曾通过，Claude 本机认证失败，CodeBuddy 尚无真实模型验收。该接口摘要以 `packages/core/src/types.ts` 为准。

调用方式：

```bash
codex exec --json --ephemeral --skip-git-repo-check <prompt>
opencode run --format json <prompt>
claude -p --verbose --output-format stream-json --no-session-persistence <prompt>
codebuddy -p --output-format stream-json --no-session-persistence <prompt>
```

### 4.5 Plugin Registry

[计划中，未实现] 插件安装、版本和执行器。当前 Skill/MCP 可用；历史 Plugin 保留兼容，新注册/绑定不支持，运行不注入。

统一管理：

- Plugin
- Skill
- MCP
- Runtime Connector

并包含：

- 注册
- 安装
- 绑定
- 权限
- 版本

当前实现为一个统一的 `Capability` 模型，包含：

| 类型 | 说明 |
| --- | --- |
| Plugin | 历史兼容记录，不再注册/新绑定，不执行 |
| Skill | 技能能力 |
| MCP | MCP 连接器 |

Agent Profile 可以从当前 Workspace 的能力里选择并绑定 Skill / MCP。Member/Viewer 的状态响应隐藏 MCP command/args；已发现和启用工具仍可用于发起请求。

Capability 已有结构化配置：

- Skill：`config.instructions`，运行时随能力清单注入
- MCP：`config.mcp`，包含 stdio 启动命令、参数、已发现工具和启用工具

当前版本的执行链路是：

```text
Topic → Agent Profile → Capability 绑定 → Runtime Prompt / Model → CLI Runtime
```

`POST /api/run/start` 会把 Agent Prompt、模型、Skill / MCP 清单和用户任务指令组装为 Runtime 输入；绑定能力时，事件流写入 `capability_activated`。Plugin 旧记录不注入。

MCP 工具发现链路：

```text
Owner / Admin → MCP Capability → stdio MCP Server → initialize + tools/list → Capability tools → Runtime Prompt
```

已完成 stdio 发现、人工请求/审批/执行 tools/call 及回写；模型自动函数调用、HTTP transport、连接池未实现。

### 4.6 当前认证与权限实现

- 密码：`scrypt` 加盐哈希，不存明文
- Session：随机 32 字节 Token，服务端只存 SHA-256 哈希；Cookie 为 `HttpOnly + SameSite=Lax`，7 天过期
- 多 Workspace：`GET /api/auth/me` 和 `GET /api/workspaces` 返回当前用户所属 Workspace；`POST /api/workspace` 创建 Workspace，创建者自动成为 Owner；`POST /api/workspace/member` 可把已注册用户加入当前 Workspace；`POST /api/workspace/member/role` 变更角色；`POST /api/workspace/member/remove` 移除成员；`POST /api/workspace/invite` 生成一次性邀请。Owner 可管理 Owner / Admin / Member / Viewer，Admin 只能管理非 Owner 成员，且不能操作最后一个 Owner 的降级或移除。邀请默认 7 天有效，注册时一次性消耗。
- Workspace 角色：Owner / Admin / Member / Viewer；Owner、Admin、Member 可以创建 Topic、启动 Run、参与 Handoff，Viewer 只读
- Topic 运行态：同一时刻只有一个 Operator；Observer 可以看过程，接受 Handoff 后成为新的 Operator
- 资源校验：Topic、Run、Handoff、Memory 都必须属于当前用户所在的 Workspace；Handoff 目标必须是同 Workspace 的可操作成员

### 4.7 当前实时事件流实现

- `GET /api/events` 返回 `text/event-stream`
- 客户端使用 `EventSource` 订阅
- 服务端状态保存后广播 `state-updated`
- 前端收到 `state-updated` 后重新请求 `/api/state`
- `/api/state` 根据 `workspaceId` 做范围选择，但身份仍由 Session 和服务端 Membership 名册决定；请求一个不属于当前用户的 Workspace 会返回 `403`
- SSE 本身不携带业务数据，仍由 `/api/state` 做 Workspace 过滤和字段脱敏

## 5. 数据与实时链路

```mermaid
sequenceDiagram
    participant U as User A
    participant W as Web Console
    participant S as API Server
    participant B as Runtime Adapter
    participant R as CLI Agent
    participant V as User B

    U->>W: Create Topic
    W->>S: createTopic()
    S-->>W: Topic created
    U->>W: Start Run
    W->>S: dispatchRun()
    S->>B: schedule()
    B->>R: execute()
    R-->>B: stdout / stderr
    B-->>S: AgentEvent
    S-->>W: Event Stream
    W-->>V: Realtime update
    U->>W: Handoff to B
    V->>S: Accept Handoff
    S-->>V: B becomes Operator
    V->>W: Continue Run
    S->>B: schedule()
    B->>R: execute()
```

## 6. 权限模型

### Workspace 角色

| 角色 | 权限 |
| --- | --- |
| Owner | 管理 Workspace、转让所有权、兜底处理 |
| Admin | 管理非Owner成员、邀请、Agent / Project / Memory / Skill / MCP |
| Member | 创建 Topic、启动 Agent、参与接力 |
| Viewer | 查看 Topic 和结果，不能执行 |

### Topic 运行态角色

| 角色 | 含义 |
| --- | --- |
| Operator | 当前唯一可操作者 |
| Observer | 可实时观察，不可发指令 |

**Workspace 角色是长期权限，Topic 角色是运行时权限，两者不混用。**

Observer 是非 Operator 的观察视角，同团队都可读取 Topic，显式名单仅展示；没有 Replay/回放。Handoff 由目标接受，不是独立审批人授权。

## 7. 多租户设计

一个 Workspace 就是一个客户租户。

核心规则：

1. 业务数据直接挂 `workspaceId` 或通过 Project/Topic/Run 关系追溯归属
2. 所有请求必须先查服务端名册
3. 前端传来的 `workspaceId` 只是范围声明，不作为身份证明
4. 跨 Workspace 查询必须被拒绝
5. 审计日志与数据属于同一个 Workspace

## 8. 推荐代码结构

[目标结构，未全部实现] database/realtime/auth/bridge 包及 plugins/skills/mcp 目录不存在；实际使用 core、runtime-shell、apps/server/src 与 adapters/*。

```text
Agent-Relay/
├── apps/
│   ├── web/
│   └── server/
├── packages/
│   ├── core/
│   ├── database/
│   ├── realtime/
│   ├── auth/
│   └── bridge/
├── adapters/
│   ├── codex/
│   ├── opencode/
│   ├── claude-code/
│   └── codebuddy/
├── plugins/
├── skills/
├── mcp/
├── docs/
└── docker-compose.yml
```

## 9. 技术选型

| 领域 | 选型 |
| --- | --- |
| 前端 | React + Vite + TypeScript |
| UI | 手写 CSS + React 组件 |
| 后端 | Node.js 内置 HTTP（后续按需演进为 Hono） |
| 持久化 | JSON 文件（后续按需演进为 SQLite / PostgreSQL） |
| ORM / 数据库 / 队列 | 未使用；Drizzle/PostgreSQL/Redis 为规划 |
| 实时 | 进程内事件总线 + SSE |
| 本地运行时 | API 内直接执行 CLI，无独立 Bridge daemon |
| 部署 | 原生静态Web/API通过，Docker Compose配置提供但运行待验收 |
| 许可证 | MIT |

