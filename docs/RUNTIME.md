# Agent Relay Runtime

## 2026-12-15 当前共享聊天

`POST /api/conversation/send`是正常共享聊天入口：Member可直接发送，FIFO归属实际作者，每Topic最多一个活动请求。ConversationService复用CLIAdapter，协议正文流式更新同一助手消息；日志和正文分开。作者或Owner/Admin停止、作者撤回自己的排队消息，停止后显式恢复。每次请求是独立CLI执行，有界历史在启动时组装，不是CLI原生resume。已发布记忆按Agent策略加入输入。

真实OpenCode双独立浏览器及新Topic记忆复用已通过；Codex最近共享聊天在时限内没有正文，不算通过。Claude本机认证失败，CodeBuddy实时模型未验证。示例视频和证据见 [EVIDENCE](EVIDENCE.md)。下面顺序接力结果为历史证据，不替代当前共享聊天验证。

## 历史Run接口

每个 Topic 最多一个活动 Run；终态通过 finishRun 幂等提交，生成一份 Artifact 并记录 finishedAt。服务保存 RuntimeHandle，Operator 可停止，进程先 SIGTERM 后有界 SIGKILL；缺失 CLI 关闭事件流。启动时把无句柄遗留活动 Run 标为中断失败，不自动重跑。Agent 修改不影响活动 Run 的配置快照。

`GET /api/runtimes?workspaceId=...` 返回安装/版本探测结果，不读取登录文件。运行目录由管理员的 `AGENT_RELAY_RUNTIME_CWD` 指定可读可执行绝对目录，默认项目根目录。模型 `default` 使用各 CLI 自身默认值。OpenCode 现在使用已有用户配置，不再强制重定向到空的 `/tmp/opencode-config`。

真实验收：Codex `0.176.0-alpha.10` 与 OpenCode `v2.4.6` 在同一测试 Topic 接力，均返回发布的记忆标记并生成 Artifact，报告在 `.acceptances/real-runtime/2026-12-10T09-46-13-706Z/result.json`。Claude Code `2.1.337` 因已有 apiKeyHelper 路径不存在导致 401，已按停止收尾；未改动全局登录配置。CodeBuddy 仅确认版本 `2.190.0`，未验证真实模型。

`pnpm verify:real-runtime` 默认尝试 Codex/Claude Code；本机已通过的组合为 `AGENT_RELAY_REAL_RUNTIMES=codex,opencode pnpm verify:real-runtime`。真实运行使用已有账号环境，证据不与 fake 验收混淆。

后续双浏览器复验在 2026-12-11 以 60 秒和 120 秒上限再次尝试 Codex/OpenCode，但 Codex 只输出启动事件，没有正文，按停止流程收尾；因此本次 T09 实时观察验收未通过。成功与失败均保留，不能用安装探测通过保证模型可用。未修改用户认证或审批设置。

MCP 已有 stdio 发现、请求、审批、执行及回写；固定版本 `@modelcontextprotocol/server-filesystem@2.4.2` 真实验收通过。MCP Server 有响应大小上限和有界进程退出。HTTP transport、连接池和 Agent 自动函数调用未实现。

## 目标

Agent Relay 通过统一的 Runtime 接口接不同 Agent 工具，让产品层不用关心每个 CLI 的具体差异。

## 当前状态

已接通：

- **Codex**
  - 调用本机 `codex exec --json --ephemeral --skip-git-repo-check`
  - 逐行读取 JSONL 输出
  - 转换成统一的 RuntimeEvent
  - 支持启动、停止、事件流
- **Claude Code**
  - 调用本机 `claude -p --verbose --output-format stream-json`
  - 逐行读取 JSONL 输出
  - 转换成统一的 RuntimeEvent
  - 支持启动、停止、事件流
- **OpenCode**
  - 调用本机 `opencode run --format json`
  - 使用本机已有配置与登录环境，管理员控制实际执行目录
  - 逐行读取 JSON 输出，提取文本、输出、结果、消息和 parts 文本
- **CodeBuddy**
  - 调用本机 `codebuddy -p --output-format stream-json --no-session-persistence`
  - 逐行读取 JSONL 输出，提取 assistant 消息和 result 结果

服务端 `POST /api/run/start` 已同时分发到以上四个 Runtime。

### Agent 能力注入

Run 启动时会根据 Topic 关联的 Agent Profile 组装 Runtime 输入：

1. 注入 Agent 的名称、描述和 Prompt
2. 注入Agent绑定的Skill/MCP：Skill注入使用说明，MCP注入连接描述和已发现工具；旧Plugin记录保留，但不执行或注入
3. 注入用户本次的任务指令
4. 把 Agent 配置的模型传给 Runtime Adapter
5. 如果绑定了可用能力，事件流写入`capability_activated`，列出Skill/MCP

实现位置：

- `apps/server/src/capabilityRuntime.ts`
- `apps/server/src/index.ts` 的 `POST /api/run/start`

这说明 Capability 绑定已经会影响真实 Run 的执行上下文，而不是只保存在数据库里。

已通过本地端到端验证：

```bash
node --import tsx scripts/verify-capability-injection.mjs
```

验证方式：使用临时状态文件和 fake Codex CLI，创建 Skill Capability、绑定 Agent Profile、创建 Topic 并启动 Run，确认事件流出现 `capability_activated`，且 Runtime 输出来自被组装后的执行上下文。真实模型行为依赖所选 CLI 和模型，仍需在真实环境复验。

### MCP stdio 工具发现

Owner / Admin 注册 MCP Capability 后，可以在资源管理页点击“发现工具”。服务端会校验 Workspace 归属和命令白名单，启动 stdio MCP Server，发送 JSON-RPC `initialize` 和 `tools/list`，并把工具清单保存到 `discoveredTools` 和 `enabledTools`。默认只允许 `node`、`npx`、`bunx`，可用 `AGENT_RELAY_MCP_ALLOWED_COMMANDS` 调整。

已通过本地端到端验证：

```bash
node --import tsx scripts/verify-mcp-discovery.mjs
```

验证方式：使用临时状态文件和一个 fake stdio MCP Server，确认 Owner 能发现 `echo` 工具，Member 被拒绝，发现结果写入当前 Workspace 的 Capability。

边界：工具发现不等于模型自动调用。当前人工请求、审批、执行 tools/call 已完成；模型自动函数调用决策尚未实现。

## 接口

Agent Relay 使用统一的 `runtime-shell` 包封装子进程管理、标准输入输出、事件队列和退出码，避免每个 Runtime Adapter 重复实现进程细节。
当前所有 Runtime 默认 5 分钟超时；超时后进程会被终止，事件流写入 `timeout` 日志并生成退出事件。

```ts
interface RuntimeAdapter {
  readonly name: RuntimeName;
  start(input: RuntimeStartInput): Promise<RuntimeHandle>;
}
```

```ts
interface RuntimeStartInput {
  prompt: string;
  cwd?: string;
  model?: string;
}
```

```ts
type RuntimeEvent =
  | { type: 'started'; at: string }
  | { type: 'log'; level: 'info' | 'error'; message: string; at: string }
  | { type: 'completed'; exitCode: number | null; at: string };
```

## 事件流

Agent Relay 不直接暴露各 Runtime 的原始事件，而是统一收敛为：

1. `started`
2. `log`
3. `completed`

这样上层 UI、审计、回放、记忆沉淀都只面向统一事件协议，后续新增 Runtime 不会影响产品层。

## 已知限制

1. 四个 Adapter 都做轻量事件格式化，不完整还原每个 CLI 的原生事件结构
2. Codex/OpenCode 已有一次真实接力证据，不代表所有模型、工具授权和上游错误都已验收
3. CodeBuddy 已完成代码接入与单测；未执行真实模型调用，端到端验证待做
4. OpenCode / CodeBuddy Adapter 都不默认绕过工具授权；因此需要授权的工具操作可能停止，需要产品层显式设计授权策略
5. Capability 注入仍是 Prompt 清单；MCP 支持人工审批后的 stdio 调用，不包含模型自动调用
6. 日志保留在历史详情，正文在共享聊天；工具权限仍由CLI自身及人工MCP审批提供，不承诺统一工具级沙箱

