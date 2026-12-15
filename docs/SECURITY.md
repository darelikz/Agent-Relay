# Agent Relay 安全边界

## 2026-12-15 实施更新

- 共享聊天提交不检查旧Operator，Owner/Admin/Member可直接发送；Viewer及跨团队拒绝。请求轮到队首时重新检查成员身份，仅作者撤回自己的排队消息，停止限作者/管理员。
- 共享助手正文使用安全Markdown渲染，不启用原始HTML。回复转记忆先成为可编辑草稿，再走审核。
- Runtime仍在服务宿主机使用该机器已有凭据，不是每用户独立凭据或工具沙箱。Project记忆范围控制模型复用，不是同团队保密边界。
- Vite升级到6.4.6，官方依赖审计通过；这不替代应用安全审计或生产验证。开发服务器只供本地开发，不作为公网部署入口。

- 默认无邀请注册不加入既有团队；模拟开关、免登录和自动入队已移除，旧数据兼容。
- 写操作校验允许 Origin，拒绝显式 cross-site 写入；无 Origin 本地客户端允许，代理须保留 Origin。
- 注册和登录限流为单进程来源地址计数；共享限流、可信代理地址策略仍需部署设计。
- SSE 按所选 Workspace 校验和订阅，成员移除后关闭旧连接；重连拉取过滤后的最新快照。
- 接力取消/重复/目标降级、单活动 Run、停止及重启恢复已验证。
- Owner/Admin 可读取本团队审计和脱敏邀请列表；审计不记录密码、Token 或完整 Prompt。
- 状态串行草稿提交成功才替换内存并通知；API 持有状态文件锁，离线恢复校验版本和校验和。

TLS、SSO、邮箱验证、密码找回、多实例、统一 CLI 工具级授权仍未完成。普通模式在宿主机执行，没有沙箱。

## 已实现

1. **密码安全**
   - 注册密码不落明文，使用 `scrypt` 加盐哈希。
   - 登录校验使用 `timingSafeEqual`。

2. **Session 安全**
   - Session Token 使用 32 字节随机数。
   - 服务端只保存 Token 的 SHA-256 哈希。
   - Cookie 使用 `HttpOnly`、`SameSite=Lax`，有效期 7 天。
   - 登出只删除当前 Session，不影响其他设备。

3. **登录限流**
   - 登录失败按来源 IP 限流：15 分钟 10 次。
   - 当前是单进程内存限流；多实例部署前必须换成共享存储。

4. **输入边界**
   - 请求体最大 1MB。
   - 字符串字段有长度上限。
   - Runtime 名称只允许 `codex`、`opencode`、`claude-code`、`codebuddy`。

5. **Workspace 数据边界**
   - `GET /api/state` 只返回当前 Membership 所属 Workspace 的数据。
   - 返回数据不包含 `passwordHash` 和 `sessions`。
   - Topic、Run、Handoff、Memory 都要校验 Workspace 归属。
   - Workspace 创建者自动成为 Owner；Owner / Admin 可把已注册用户加入 Workspace、变更成员角色、移除成员。
   - Admin 不能创建 Owner、修改 Owner 或移除 Owner；系统拒绝降级或移除最后一个 Owner。
   - Capability（Skill / MCP）按 Workspace 过滤，Agent Profile 只能绑定同 Workspace 的能力；历史 Plugin 兼容加载，新注册/绑定拒绝且不运行。
   - Member/Viewer 返回的 MCP 配置隐藏启动 command/args，不改变持久化原始配置；Owner/Admin 保留管理权限。
   - 只有 Owner / Admin 可以注册 Capability 和发现 MCP 工具；Member 可以创建 Agent 并绑定已有能力，Viewer 只读。
   - 邀请 Token 只在创建响应中返回一次，服务端只保存其 SHA-256 哈希。
   - 邀请默认 7 天过期，使用一次后立即失效；重复使用会返回 `409`。
   - 跨 Workspace 数据过滤已有单测覆盖，包括 Project、Agent、Topic、Run、Artifact、Handoff、Memory、成员和用户列表。
   - 团队记忆按 Workspace 过滤：Member / Admin / Owner 只能把记忆提交到自己所在的 Workspace，且来源 Topic 必须属于该 Workspace。
   - 团队记忆审核只有 Owner / Admin 可以执行；Member 只能提交 `draft`，不能发布或拒绝。
   - 只有 `published` 记忆会进入 Runtime Prompt；`draft` 和 `rejected` 不注入。
   - Runtime 注入按 Agent 的 `memoryPolicy` 收窄：Workspace 只读 Workspace 级记忆；Project 额外读取同 Project 的 Project 级记忆；Topic 只读取来源匹配当前 Topic 的记忆。单次最多注入 20 条。
   - 旧版本记忆迁移为 `published`、Workspace 级、`legacy-user` 创建，避免历史数据丢失；这不是新权限的默认放行，只是兼容旧数据。

6. **Topic 运行态边界**
   - 旧独立Run/Handoff接口仍检查当前Operator；遇到共享聊天Run，停止必须转入作者/Admin校验，手动complete不能伪造聊天成功。
   - Handoff 目标必须是同 Workspace 的 Owner / Admin / Member。
   - Viewer 只能读，不能执行。

7. **Runtime 授权边界**
   - Runtime 名称使用白名单，只能从四个已声明 Adapter 中选择。
   - CodeBuddy Adapter 不使用 `-y / --dangerously-skip-permissions`，不默认绕过工具授权。
   - OpenCode Adapter 不使用 `--auto`，不默认绕过工具授权。
   - Runtime输出保存为日志，协议中的助手正文同步到共享消息，不进入shell/SQL或原始HTML执行路径。
   - Runtime 默认 5 分钟超时，超时后自动终止进程，避免异常 CLI 长时间占用资源。

8. **MCP 授权边界**
   - MCP 当前只支持 stdio transport。
   - 启动命令使用白名单，默认只允许 `node`、`npx`、`bunx`；可用 `AGENT_RELAY_MCP_ALLOWED_COMMANDS` 配置。
   - 工具发现只执行 JSON-RPC `initialize` 和 `tools/list`，不会执行 `tools/call`。

9. **实时事件流边界**
   - `GET /api/events` 必须已登录。
   - SSE 只发送通知事件，不携带业务数据。
   - 业务数据仍由 `/api/state` 返回，并继续执行 Workspace 过滤和字段脱敏。

## 当前边界

这是本地原型，不是生产级身份系统：

1. 没有 HTTPS 终端；生产部署必须放在反向代理或网关后面。
2. 没有 OAuth / SSO / 邮箱验证 / 密码找回。
3. 邀请支持一次有效、7 天过期、列表和撤销；尚未做批量邀请和邮箱白名单。
4. 无邀请注册不加入既有团队，没有模拟 Demo 或免登录；旧演示数据保留但不自动作为真实团队使用。
5. 登录限流是单进程内存态，多实例部署会失效。
6. 状态文件适合单机演示，不适合高并发与多进程写入。
7. 审计已实现，限管理员读取同团队记录；长期保留策略与导出未实现。
8. Runtime 的工具级授权仍依赖各 CLI 自身策略，Agent Relay 尚未提供统一的工具审批台。
9. 旧 Demo 环境变量不再生效，不能开启模拟 Run、自动入队或免登录。

## 环境变量

- `AGENT_RELAY_ALLOWED_ORIGINS`：允许携带 Cookie 跨域访问 API 的来源，逗号分隔；默认 `http://localhost:5173`。
- `AGENT_RELAY_STATE_FILE`：状态文件位置。
- `AGENT_RELAY_SECURE_COOKIES`：设置为 `1` 时，Session Cookie 附加 `Secure`，用于 HTTPS 部署。
