# Agent Relay 领域模型

## 1. 核心概念

```text
Workspace
├── Membership
├── Capability（Skill / MCP）
├── Agent Profile
│   ├── Model Config
│   ├── Prompt
│   ├── Skill Binding
│   └── MCP Binding
├── Project
│   └── Topic
│       ├── Run
│       ├── Artifact
│       └── Event
├── Memory
└── Audit Log
```

领域归属和产品引导是两件事：

- **领域归属**：Agent Profile 和 Project 都是 Workspace 级资源；Topic 通过 `agentProfileId` 选择执行 Agent，通过 `projectId` 归入业务线。
- **产品引导**：先创建 Agent，再创建 Topic；Project 可以在创建 Topic 时补齐，Capability 可以稍后绑定。

## 2. 概念定义

### Workspace

租户边界，一个客户公司就是一个 Workspace。

### Membership

用户与 Workspace 的关系，包含长期权限。

### Capability

Workspace 级可复用能力。当前支持 Skill 和 MCP：

- Skill 保存使用说明，运行时随 Agent Prompt 注入
- MCP 保存 stdio 连接配置、已发现工具和启用工具
- 历史 Plugin 记录保留兼容加载，新注册/新绑定拒绝，运行不注入；没有 Plugin 执行器。

### Project

Workspace 内的业务分组，用来组织 Topic、Memory 和 Artifact。Project 不是创建 Agent 的前置条件。

### Agent Profile

Agent 的配置集合，包含：

- 名称与描述
- Prompt
- Model
- Skill
- Plugin（仅历史兼容）
- MCP
- 记忆策略

Agent Profile 是 Workspace 级资产，可以被多个 Project 和 Topic 复用。

### Topic

一个共享任务现场。用户在 Topic 中启动 Agent、观察过程、接力、沉淀结果。当前没有 status、完成/归档/重开接口；界面状态来自最近 Run。同 Workspace 全体成员可以观察，observerUserIds 仅用于展示显式观察名单，不是私有访问控制或通知订阅。

### Run

一次具体执行。

一个 Topic 可以有多个 Run。

### Message

共享聊天保存用户原文、作者、Topic、请求和时间；助手回复绑定请求并流式更新。`POST /api/conversation/send`供成员直接发送，不检查旧Operator。独立留言/讨论功能仍未实现。

### Event

运行过程事件，用于实时观察和接力；管理审计另存 AuditRecord，回放未实现。

当前包含 Topic 创建、资源创建、Run 启动、能力激活、Agent 输出、Run 完成、Handoff、Memory 等事件。`capability_activated` 表示 Agent 绑定的 Skill / MCP 已注入本次 Runtime 执行上下文，历史 Plugin 不注入。

### Artifact

Run 输出拼接成的文本摘要。没有文件采集、diff、版本或下载，不能宣称保存了模型修改的代码文件。

### Memory

成员提交经验，管理员审核发布。写入范围为 Workspace/Project；Topic 为来源，Agent 的 topic 策略按来源收窄，不是独立 Topic 写入范围。Private 类型为历史预留，API 不支持。

当前生命周期：

```text
Member 提交 draft → Owner / Admin 审核 → published / rejected
```

只有 `published` 记忆才计入 Workspace 的团队记忆资产；`draft` 是待审核提案，`rejected` 保留审核痕迹。记忆记录创建人、审核人、时间、标签、生效范围和来源 Topic。

### Audit Log

审计日志，记录谁在什么时候做了什么。

## 3. 状态机

### Topic 生命周期

[计划中，未实现] active/completed/archived 和完成、归档、重开操作。当前仅保存 Topic 记录，不画已生效状态机。

### Run 生命周期

```mermaid
stateDiagram-v2
    [*] --> Running
    Running --> Succeeded
    Running --> Failed
    Running --> Stopped
    Succeeded --> [*]
    Failed --> [*]
    Stopped --> [*]
```

### Handoff 生命周期

```mermaid
stateDiagram-v2
    [*] --> Offered
    Offered --> Cancelled: 发起人取消
    Offered --> Accepted: 目标成员接受
    Offered --> Invalid: 原Operator变更或目标失去权限
```

接受前校验当前 Operator、目标 Membership 和活动 Run。没有独立审批人、交接原因字段或进程迁移。Run 的 queued/waiting 仅类型预留，当前直接 running；重启遗留活动 Run 收为 failed，不重跑。

## 4. 数据关系

```mermaid
erDiagram
    WORKSPACE ||--o{ MEMBERSHIP : has
    WORKSPACE ||--o{ PROJECT : contains
    WORKSPACE ||--o{ AGENT_PROFILE : contains
    WORKSPACE ||--o{ CAPABILITY : contains
    WORKSPACE ||--o{ MEMORY : contains
    WORKSPACE ||--o{ AUDIT_LOG : contains
    PROJECT ||--o{ TOPIC : contains
    AGENT_PROFILE ||--o{ TOPIC : selected_by
    TOPIC ||--o{ RUN : contains
    TOPIC ||--o{ ARTIFACT : produces
    TOPIC ||--o{ EVENT : emits
    RUN ||--o{ EVENT : emits
    RUN ||--o{ ARTIFACT : produces
```

## 5. 核心接口

下列 Service 为概念草案，没有对应 Service 类；archiveTopic/search 为计划方法，实际执行使用 Node HTTP API。

### Workspace

```ts
interface WorkspaceService {
  createWorkspace(input: CreateWorkspaceInput): Promise<Workspace>;
  listWorkspaces(userId: string): Promise<WorkspaceSummary[]>;
  getWorkspace(workspaceId: string): Promise<Workspace>;
}
```

### Topic

```ts
interface TopicService {
  createTopic(input: CreateTopicInput): Promise<Topic>;
  listTopics(projectId: string): Promise<TopicSummary[]>;
  getTopic(topicId: string): Promise<Topic>;
  archiveTopic(topicId: string): Promise<void>;
}
```

### Run

```ts
interface RunService {
  start(input: StartRunInput): Promise<Run>;
  stop(runId: string): Promise<void>;
  listEvents(runId: string): Promise<AgentEvent[]>;
}
```

### Handoff

```ts
interface HandoffService {
  offer(topicId: string, toUserId: string): Promise<Handoff>;
  cancel(handoffId: string): Promise<void>;
  accept(handoffId: string): Promise<Operator>;
}
```

### Memory

```ts
interface MemoryService {
  save(input: SaveMemoryInput): Promise<MemoryItem>;
  list(scope: MemoryScope): Promise<MemoryItem[]>;
  search(query: string, scope: MemoryScope): Promise<MemoryItem[]>;
}
```

实际 API 已增加：

```text
POST /api/memory          # Member / Admin / Owner 提交草稿
POST /api/memory/review   # Owner / Admin 发布或拒绝
```

