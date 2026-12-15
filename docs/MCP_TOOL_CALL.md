# Agent Relay MCP 工具调用

## 1. 已完成的能力

Agent Relay 现在支持 MCP stdio 工具调用闭环：

```text
发现工具 → 发起调用请求 → 审批 → 执行 tools/call → 结果回写 → 事件流可见
```

这不是“只把工具清单注入 Prompt”。用户可以真的发起一次 MCP 调用，经过审批后由服务端执行 JSON-RPC `tools/call`，并把结果写回 `mcpToolCalls` 和 Topic 事件流。

## 2. 权限模型

| 动作 | Viewer | Member | Admin | Owner |
| --- | --- | --- | --- | --- |
| 查看 Capability 和工具清单 | 可以 | 可以 | 可以 | 可以 |
| 注册 / 发现 MCP Capability | 不可以 | 不可以 | 可以 | 可以 |
| 发起工具调用请求 | 不可以 | Topic Operator 可以 | 可以 | 可以 |
| 审批工具调用 | 不可以 | 不可以 | 可以 | 可以 |
| 执行已批准调用 | 不可以 | 不可以 | 可以 | 可以 |
| 查看调用结果 | 可以 | 可以 | 可以 | 可以 |

第一版有意把“执行”限制在 Owner / Admin，避免 Member 绕过审批直接执行。

## 3. API

### 发起请求

```http
POST /api/capability/mcp/tool-call
```

请求体：

```json
{
  "workspaceId": "ws_demo",
  "topicId": "topic_xxx",
  "capabilityId": "capability_xxx",
  "toolName": "echo",
  "arguments": { "message": "hello" }
}
```

返回 `pending` 状态的调用请求。

### 批准

```http
POST /api/capability/mcp/tool-call/approve
```

请求体：

```json
{
  "workspaceId": "ws_demo",
  "requestId": "mcp_tool_call_xxx"
}
```

### 拒绝

```http
POST /api/capability/mcp/tool-call/reject
```

请求体同批准接口。

### 执行

```http
POST /api/capability/mcp/tool-call/execute
```

服务端会：

1. 校验请求仍为 `approved`
2. 标记为 `running`
3. 启动 stdio MCP Server
4. 执行 `initialize`
5. 发送 `notifications/initialized`
6. 执行 `tools/call`
7. 写入结果或错误
8. 广播状态更新，前端通过 SSE 刷新

### 状态查询

`GET /api/state?workspaceId=<workspaceId>` 会返回当前 Workspace 内的 `mcpToolCalls`。

## 4. 状态机

```text
pending → approved → running → succeeded
pending → rejected
running → failed
```

事件流事件：

| 事件 | 含义 |
| --- | --- |
| `tool_call_requested` | 用户发起调用请求 |
| `tool_call_approved` | Owner / Admin 批准 |
| `tool_call_rejected` | Owner / Admin 拒绝 |
| `tool_called` | 服务端开始执行 |
| `tool_result` | 调用成功并返回结果 |
| `tool_failed` | 调用失败并记录错误 |

## 5. 安全边界

1. 只支持 stdio transport
2. 启动命令必须在 `AGENT_RELAY_MCP_ALLOWED_COMMANDS` 白名单里
3. Capability 必须属于当前 Workspace
4. Topic 必须属于当前 Workspace
5. 工具必须在 `enabledTools` 里
6. 参数必须是 JSON object
7. 请求体最大 1MB
8. 调用默认 30 秒超时，超时后终止 MCP Server
9. 不默认跳过审批
10. 结果只写入状态和事件流，不进入 shell、SQL 或 DOM 执行路径

## 6. 验收

```bash
cd /path/to/Agent-Relay
pnpm verify:mcp-tool-call
```

预期输出：

```text
[mcp-tool-call] PASS
[mcp-tool-call] permission: member approval denied
[mcp-tool-call] status: succeeded
[mcp-tool-call] result: {"content":[{"type":"text","text":"echo:hello from member"}]}
[mcp-tool-call] events: tool_call_requested → tool_call_approved → tool_called → tool_result
```

该脚本使用 fake stdio MCP Server 和临时状态文件，不依赖真实网络服务。

## 7. 未完成边界

1. 不支持 MCP HTTP transport
2. 每次调用新启动一个 MCP Server，没有持久连接池
3. Agent 不会自动决定何时调用工具；第一版由人在 Topic 现场发起
4. 尚未按工具 Schema 做参数校验
5. 尚未做敏感结果自动脱敏
6. 尚未做工具级调用配额和完整审计报表

这些能力可以在后续版本补，但不影响当前演示“受审批控制的 MCP 工具调用闭环”。
