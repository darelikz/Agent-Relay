# Agent Relay GitHub 架构对标

## 结论先行

Agent Relay 不是重新造一个大而全的 Agent 平台，而是吸收几类已经验证过的开源模式，组合成“团队协作优先”的产品。

最值得借鉴的方向：

1. **LangGraph**：状态机、checkpoint、事件流、human-in-the-loop
2. **LobeHub**：Agent Profile、插件生态、Workspace / Project / Topic 的产品分层
3. **Dify**：Workspace 级协作、工具集成、模型与工作流的抽象
4. **OpenHands / Continue**：本地 runtime、沙箱执行、代码型 Agent 接入
5. **CrewAI / AutoGen**：角色、任务、交接和多 Agent 编排
6. **Flowise / n8n**：节点化工作流、集成市场和插件注册

Agent Relay 应该吸收这些项目的“模块形态”，不要复制它们的完整产品面。

## 一、对标项目概览

| 项目 | 核心定位 | 对 Agent Relay 的启发 | 不建议照搬的部分 |
| --- | --- | --- | --- |
| LobeHub | 团队级 Agent 产品平台 | Agent Profile、Plugin/Skill/MCP、Workspace/Project/Topic | 不必复制完整聊天产品和大而全市场 |
| Dify | Agentic Workflow + RAG + 工具生态 | Workspace、模型接入、工具集成、可视化编排 | 不必把低代码 workflow 当成核心主链路 |
| LangGraph | 状态化 Agent 编排框架 | checkpoint、event stream、human-in-the-loop、memory | 不必让用户直接面对底层图结构 |
| CrewAI | 角色化多 Agent 协作 | 角色、任务、交接、团队协作语义 | 框架偏单用户，需补 Workspace 和权限层 |
| AutoGen | 多 Agent 会话与执行框架 | 多 Agent 会话、执行器、human-in-the-loop | 不是完整产品形态，需补 UI 和租户层 |
| OpenHands | 面向代码任务的 Agent 运行环境 | 本地 runtime、沙箱、文件系统、工具执行 | 过偏代码任务，不适合直接当通用工作台 |
| Continue | 开源编码 Agent | 本地 Agent、IDE/CLI 接入、代码上下文 | 不提供完整团队协作层 |
| Flowise | 可视化 AI 工作流 | 节点化编排、工具注册、数据流 | 过重 workflow 编辑器，容易把产品做复杂 |
| n8n | 自动化工作流平台 | 集成生态、触发器、队列、工作流执行 | 通用自动化优先，不是 Agent 协作优先 |
| Mastra | TypeScript Agent 框架 | TypeScript 生态、工作流、工具集成 | 仍偏开发者框架，缺少产品化的协作面 |

## 二、按能力拆解

### 1. Workspace 与多租户

最能参考的是 **LobeHub** 和 **Dify**。

两者都证明了一个事实：

> 用户、Agent、数据、权限必须围绕 Workspace 组织，而不是围绕个人账号组织。

Agent Relay 应采用：

1. `Workspace` 是租户和权限边界
2. 所有核心数据都挂 `workspace_id`
3. `Membership` 决定长期权限
4. `Agent Profile` 是 Workspace 内可复用的执行配置
5. `Project` 是 Workspace 内的业务分组
6. `Topic` 是共享任务现场

产品引导采用 Agent-first：进入 Workspace 后先创建或选择 Agent，再创建 Topic。Project 只是 Topic 的归类，Capability 只是 Agent 的增强配置。这个顺序参考了 LobeHub / Dify 的“应用优先”心智，以及 CrewAI / AutoGen 的“先定义角色，再派任务”心智。

不建议引入 Organization 嵌套 Workspace。

### 2. Agent Profile

最能参考的是 **LobeHub** 和 **Dify**。

值得借鉴：

1. Agent 不是模型本身，而是配置集合
2. Agent Profile 应包含模型、提示词、工具、记忆策略
3. Agent 可被多个 Project 和 Topic 复用
4. Agent Profile 是 Workspace 资产，不是个人资产

Agent Relay 中 Agent Profile 至少应包含：

```text
Agent Profile
├── 模型配置
├── Persona / System Prompt
├── Skill 绑定
├── Plugin 绑定
├── MCP 绑定
├── Memory 策略
└── Runtime 约束
```

### 3. 插件与能力生态

最能参考的是 **LobeHub**、**Dify**、**Flowise**、**n8n**。

共同规律：

1. 能力来源必须是可插拔的
2. 能力要有注册、安装、绑定、权限和版本
3. Agent 不应直接依赖某个具体工具实现
4. Plugin / Skill / MCP / Runtime Connector 应统一进入能力层

Agent Relay 的能力层建议：

```text
Capability Layer
├── Plugin Registry
├── Skill Registry
├── MCP Connector
├── Runtime Connector
└── Permission Model
```

不建议一开始做完整插件市场。第一版先做内置插件和 Workspace 级安装，商业市场后置。

### 4. 协作与事件流

最能参考的是 **LangGraph**。

LangGraph 的关键启发不是图编排，而是：

1. 执行状态和执行事件分开
2. checkpoint 支撑恢复和回放
3. event stream 支撑实时观察
4. human-in-the-loop 支撑人工介入

Agent Relay 应采用同样思路：

```text
Topic
├── Message
├── Run
├── Event
└── Artifact
```

其中：

1. `Message` 是给人看的语义层
2. `Run` 是一次执行
3. `Event` 是实时过程和审计层
4. `Artifact` 是产物

这样 B 实时看到 A 的过程，不是靠前端轮询，而是靠事件流。

### 5. 多 Agent 编排

最能参考的是 **CrewAI**、**AutoGen**、**LangGraph**。

可借鉴的概念：

1. Role：角色职责
2. Task：明确任务
3. Handoff：交接
4. Human-in-the-loop：人工介入
5. Group execution：多 Agent 共同完成

但 Agent Relay 不应该让用户直接配置复杂图。

第一版建议只做：

1. 一个 Topic 内单人操作，多人观察
2. Operator / Observer / Replay 三种运行态角色
3. 明确 Handoff 事件
4. 后续再引入多 Agent 编排

### 6. 本地 Runtime

最能参考的是 **OpenHands**、**Continue**。

值得借鉴：

1. Agent 可以跑在用户本地
2. 执行过程需要沙箱和权限控制
3. 文件、命令、浏览器等能力要统一抽象
4. Runtime Adapter 屏蔽不同 CLI 工具差异

Agent Relay 的 Runtime Adapter 应统一为：

```ts
interface RuntimeAdapter {
  start(input: RunInput): Promise<RunHandle>;
  stream(handle: RunHandle): AsyncIterable<AgentEvent>;
  stop(handle: RunHandle): Promise<void>;
}
```

这样可以接入：

- Codex
- OpenCode
- Claude Code
- CodeBuddy
- 其他本地 Agent

### 7. Memory

最能参考的是 **LangGraph** 和 **Dify**。

LangGraph 证明了记忆应该区分：

1. 工作态上下文
2. 可恢复状态
3. 长期记忆
4. 跨 session 记忆

Agent Relay 应区分：

1. Workspace Memory：团队共享
2. Project Memory：业务线共享
3. Topic Memory：单任务上下文

第一版先做手动沉淀，后续再做自动提取。

## 三、建议吸收的架构模式

### 1. 从 LobeHub 吸收产品分层

```text
Workspace
├── Project
│   ├── Agent
│   └── Topic
└── Plugin / Skill / MCP
```

这是产品层，不能丢。

### 2. 从 LangGraph 吸收执行内核

```text
Run
├── State
├── Event Stream
├── Checkpoint
└── Interrupt / Resume
```

这是协作和接力能不能稳定的关键。

### 3. 从 OpenHands 吸收本地执行

```text
Local Bridge
├── Runtime Adapter
├── Filesystem
├── Process
└── Artifact Upload
```

这是接入客户已有 CLI 工具的关键。

### 4. 从 Dify 吸收工具生态

```text
Tool Provider
├── Plugin
├── Credential
├── Permission
└── Model Provider
```

工具生态要做，但不要第一版做完整市场。

### 5. 从 n8n / Flowise 吸收工作流思想

```text
Node
├── Trigger
├── Action
├── Condition
└── Loop
```

这适合未来扩展自动化能力，不适合作为 MVP 主路径。

## 四、Agent Relay 应该避免的坑

### 1. 不要先做复杂图编排

用户的第一需求不是画图，而是协作。

第一版应该是 Topic + Event Stream + Handoff，而不是复杂 DAG。

### 2. 不要把 Agent 当成模型

Agent 是配置集合，模型只是其中一部分。

```text
Agent = Persona + Prompt + Model + Tools + Memory + Runtime Policy
```

### 3. 不要把 Workspace 当成用户属性

Workspace 是租户边界，不是个人偏好。

### 4. 不要把插件市场放在第一阶段

插件生态必须保留，但市场可以后置。

第一版先做：

1. 内置插件
2. MCP
3. Skill
4. Runtime Connector

### 5. 不要只做代码 Agent

OpenHands、Continue 很强，但 Agent Relay 应该做通用协作平台，而不是只做代码工具。

## 五、Agent Relay 的合成架构

综合以上项目，Agent Relay 应该是：

```text
┌────────────────────────────────────────────┐
│             Collaboration Layer             │
│   Workspace / Project / Topic / Handoff    │
└────────────────────────────────────────────┘
                    │
┌────────────────────────────────────────────┐
│               Agent Layer                   │
│   Agent Profile / Model / Prompt / Memory   │
└────────────────────────────────────────────┘
                    │
┌────────────────────────────────────────────┐
│             Capability Layer                │
│   Plugin / Skill / MCP / Permission          │
└────────────────────────────────────────────┘
                    │
┌────────────────────────────────────────────┐
│              Runtime Layer                  │
│   Local Bridge / Runtime Adapter / Sandbox   │
└────────────────────────────────────────────┘
```

核心结论：

1. **LobeHub 给了产品形态**
2. **LangGraph 给了执行内核**
3. **OpenHands 给了本地运行时**
4. **Dify 给了工具生态**
5. **CrewAI 给了协作语义**

Agent Relay 是这些能力的重新组合，而不是单一项目的复制。

## 六、主要参考仓库

1. LobeHub  
   https://github.com/lobehub/lobehub

2. Dify  
   https://github.com/langgenius/dify

3. LangGraph  
   https://github.com/langchain-ai/langgraph

4. CrewAI  
   https://github.com/crewAIInc/crewAI

5. AutoGen  
   https://github.com/microsoft/autogen

6. OpenHands  
   https://github.com/All-Hands-AI/OpenHands

7. Continue  
   https://github.com/continuedev/continue

8. Flowise  
   https://github.com/FlowiseAI/Flowise

9. n8n  
   https://github.com/n8n-io/n8n

10. Mastra  
    https://github.com/mastra-ai/mastra

## 七、后续动作

1. 确认 Agent Relay 的 MVP 边界
2. 确认 Plugin / Skill / MCP 的最小接口
3. 设计 Workspace / Project / Topic / Agent / Run 的数据库结构
4. 设计 Local Bridge 协议
5. 实现第一个端到端 Demo：A 启动 Codex，B 实时观察并接力

