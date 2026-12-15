# Agent Relay 实时事件流

## 当前实现

1. `GET /api/events?workspaceId=...` 返回 `text/event-stream`，校验所选 Workspace 的 Membership
2. 登录用户才能订阅
3. 服务端提交成功后仅向发生变更的 Workspace 发布 `state-updated`
4. 前端使用 `EventSource` 接收事件
5. 收到 `state-updated`、EventSource 打开或浏览器恢复联网后重新请求当前 Workspace 的 `/api/state`
6. 切换 Workspace 时清理旧订阅及 online/offline 监听；被移除成员的连接在状态提交后关闭

## 安全边界

1. SSE 连接必须已登录
2. SSE 事件不携带业务数据
3. 业务数据仍通过 `/api/state` 返回
4. `/api/state` 继续执行 Workspace 过滤和字段脱敏

## 当前限制

1. 单进程内存事件总线，多实例部署需要换成 Redis Pub/Sub 或消息队列
2. 断线后通过最新快照收敛，不保证每个通知重放；完整事件列表仍由过滤后的 `/api/state` 返回
3. 没有事件序号，不能做增量同步

## 演示效果

- A 创建 Topic 或启动 Run
- B 不需要手动刷新
- B 的页面自动出现新 Topic 或新事件
- A 发起 Handoff 后，B 的页面自动出现可接受的 Handoff
