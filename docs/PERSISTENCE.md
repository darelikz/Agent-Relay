# Agent Relay 持久化

## 2026-12-11 实施更新

API 请求在 StateStore 中串行构造草稿，写成功后替换内存并通知 SSE。后台 Run 输出按 ID 更新最新草稿，避免旧对象覆盖其他请求。写文件使用唯一临时文件和原子 rename，失败不发布成功状态；服务启动持有 `<state.json>.lock`，正常退出释放，检测无存活 PID 的旧锁后恢复。

支持 `pnpm backup [state.json] [backup.json]`，包含格式版本、时间和校验和；`pnpm restore <backup.json> [state.json]` 校验关键字段、状态、版本和校验和，服务持锁时拒绝恢复。恢复需停服，并使用同一个规范绝对路径。旧数据迁移仍由 loadState 完成，损坏文件不会默默重置。

原生恢复验收覆盖：备份、活动服务拒绝恢复、停服恢复、遗留活动 Run 收尾、恢复后新 Run、再次重启 Artifact 不重复。状态还包含审计和已撤销邀请记录。详见 [DEPLOYMENT.md](DEPLOYMENT.md)。

## 目标

Agent Relay 现在先把“重启不丢数据”这件事收掉，优先保证最小可演示、可自部署、可快速迭代。

## 当前方案

- 状态文件：`.data/state.json`
- 可用环境变量：`AGENT_RELAY_STATE_FILE`
- 写入方式：先写临时文件，再原子 rename
- 写入时机：
  - Topic 创建
  - Run 启动 / 结束
  - Handoff 创建 / 接受
  - Memory 保存
  - MCP Capability 注册 / 工具发现
  - MCP 工具调用请求、审批、执行和结果回写

## 存的是什么

- Workspace
- Project
- Agent Profile
- Topic
- Run
- Event
- Handoff
- Memory
- Capability
- McpToolCallRequest

## 当前边界

这是**文件持久化**，不是数据库。

适合：

1. 本地原型
2. 单机自部署
3. 演示和联调

不适合：

1. 多进程并发写
2. 大规模数据
3. 高可靠性生产环境

## 后续升级

后续可评估（本轮未采用）：

1. SQLite + Drizzle ORM
2. 再演进到 PostgreSQL

这样可以从“文件态”平滑升级到“轻量数据库”，再演进到“服务端数据库”。
