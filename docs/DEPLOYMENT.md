# Agent Relay 部署指南

## 2026-12-11 实施更新

本项目独立安装，需要 Node.js >=22.15.1 和 pnpm 10.29.3。默认无邀请注册不会加入任何已有团队。当前已完成原生单机交付及恢复演练，以下旧章节中的 Vite preview 仍可用于开发，但正式单机启动改用：

```bash
cd /path/to/Agent-Relay
pnpm install --frozen-lockfile
pnpm build
AGENT_RELAY_ALLOWED_ORIGINS=http://127.0.0.1:3011 pnpm start
```

`pnpm start` 在 http://127.0.0.1:3011 同时提供 Web、API 和 `/health`。运行目录默认项目根目录，可用 `AGENT_RELAY_RUNTIME_CWD=/absolute/path/to/team-project` 指定管理员配置的可读可执行绝对目录；浏览器不能指定任意目录。模型 `default` 表示使用 CLI 自身默认模型。

原生干净安装、构建、静态资源、SPA、账号与团队、状态锁、离线备份恢复、中断 Run 恢复及恢复后执行已通过。详见 `.acceptances/clean-install/2026-12-10T10-01-48-482Z/result.json` 和 `.acceptances/deployment/2026-12-10T09-47-28-203Z/result.json`。

### 容器

镜像采用多阶段构建：构建阶段安装依赖；运行阶段仅带打包 API 和静态 Web，以 node 用户执行，不包含源码或开发依赖。配置校验不等于镜像运行验收。

Compose 现在包含应用、持久卷、非 root 用户、健康检查，替代原来预留 PostgreSQL/Redis 的配置：

```bash
docker compose config --quiet
docker compose build
docker compose up -d
```

端口绑定到本机 3011，数据保存在 `relay-state` 卷。镜像不包含四种 Agent CLI，也不默认挂载宿主凭据；缺失 CLI 显示不可用。真实 Runtime 验收使用原生方式。本次只验证了 Compose 配置，Docker daemon 不可用，镜像构建和持久卷重启尚未验收。

模拟 Demo 和 demo profile 已移除，仅部署实际账号与团队流程；镜像仍不包含宿主 CLI 凭据。

可在本机用 `pnpm build:server` 构建 `dist/server.mjs`，然后运行 `AGENT_RELAY_VERIFY_BUNDLE=1 pnpm verify:deployment` 验证同一打包入口。本轮打包静态资源、注册、备份恢复和中断收尾通过；这不替代 Docker 持久卷验收。

### 备份和恢复

```bash
pnpm backup .data/state.json .data/backups/pre-upgrade.json
# 先停止 API，再恢复
pnpm restore .data/backups/pre-upgrade.json .data/state.json
```

备份含格式版本、时间和 SHA-256 校验；已存在输出拒绝覆盖。API 持有状态文件锁时拒绝恢复；停服后校验备份并原子替换。所有进程应使用同一个规范绝对状态路径，避免不同符号链接绕过锁。备份含账号哈希和会话记录，按团队数据保管。

升级前保留已验证源码、锁文件、构建产物及备份。升级失败时停服、回到已验证版本、恢复对应备份；当前没有 Git 仓库，不提供虚构回滚 commit。

### 运行和验收边界

- `pnpm verify:ui`、`pnpm verify:api`、`pnpm verify:deployment` 自行启动独立服务，不需要先启动开发服务，也不使用开发数据文件。
- Cookie 写操作校验实际 Origin；无 Origin 的本地客户端允许，显式 `Sec-Fetch-Site: cross-site` 写操作拒绝。反向代理须保留 Origin。
- HTTPS 代理配置仍需实际域名/TLS 演练；部署时设置实际 Origin 和 `AGENT_RELAY_SECURE_COOKIES=1`。
- JSON 单进程存储和进程内 SSE 不支持多实例；完整快照写入有性能成本，长 MCP 请求会占用串行请求队列。
- CI 工作流已提供，但无远程仓库，未取得远程运行证据。Docker、TLS、远程 CI 不算已验收。

以下为恢复版本的部署背景；如与以上更新冲突，以以上更新为准。

本文描述当前版本的**可演示部署**。它适合本机演示、局域网演示和单服务器试点，不适合直接作为多实例生产系统使用。

## 1. 部署形态

当前版本包含两个进程：

```text
Browser
  └── Web Console（React + Vite）
        └── /api proxy
              └── API Server（Node.js + TypeScript）
                    └── Runtime Adapter
                          └── codex / opencode / claude / codebuddy
```

状态存储：

- 默认使用 `Agent-Relay/.data/state.json`
- 事件流使用进程内事件总线
- 不需要 PostgreSQL 或 Redis

当前应用不连接 PostgreSQL / Redis；Compose 配置已改为应用服务与数据卷。

## 2. 前置条件

| 依赖 | 要求 | 用途 |
| --- | --- | --- |
| Node.js | 22.15.1 或以上 | 运行前后端 |
| pnpm | 10.29.3 | workspace 依赖管理 |
| Agent CLI | 按需安装 | Runtime Adapter 调用 |

Runtime 按需安装：

```bash
codex --version
opencode --version
claude --version
codebuddy --version
```

不需要四种都安装。没有安装的 Runtime 只是不能启动对应 Run，不影响其他功能。

## 3. 本地开发部署

进入项目目录：

```bash
cd /path/to/Agent-Relay
```

Agent Relay 使用本项目依赖。首次启动先执行 `pnpm install --frozen-lockfile`。

启动 API 服务：

```bash
pnpm dev:server
```

预期输出：

```text
[agent-relay] API server listening on http://127.0.0.1:3011
```

另开一个终端，启动 Web：

```bash
pnpm dev:web
```

打开：

```text
http://localhost:5173
```

注册用户可创建自己的 Workspace，创建者成为 Owner。

启动前可以先跑两条端到端验证：

```bash
pnpm verify:capabilities
pnpm verify:mcp
```

预期分别输出 `[capability-injection] PASS` 和 `[mcp-discovery] PASS`。

## 4. 构建后预览部署

适合给同事演示一个更接近生产的前端构建。

### 4.1 构建前端

```bash
pnpm --filter @agent-relay/web build
```

预期输出：

```text
✓ built in ...
```

构建产物在：

```text
Agent-Relay/apps/web/dist
```

### 4.2 启动 API

```bash
PORT=3011 HOST=127.0.0.1 \
AGENT_RELAY_STATE_FILE=.data/state.json \
pnpm --filter @agent-relay/server exec tsx src/index.ts
```

### 4.3 启动前端预览

```bash
pnpm --filter @agent-relay/web exec vite preview --host 0.0.0.0
```

访问：

```text
http://<你的局域网IP>:4173
```

`vite preview` 会把 `/api` 请求代理到本机 `3011`，浏览器只访问前端端口，不需要直接访问 API。

## 5. 单服务器 Nginx 部署

适合固定域名 / HTTPS 试点。

### 5.1 构建前端

```bash
cd /path/to/Agent-Relay
pnpm install
pnpm --filter @agent-relay/web build
```

### 5.2 启动 API

建议用 `systemd` 或 `pm2` 托管：

```bash
PORT=3011 HOST=127.0.0.1 \
AGENT_RELAY_STATE_FILE=.data/state.json \
AGENT_RELAY_SECURE_COOKIES=1 \
pnpm --filter @agent-relay/server exec tsx src/index.ts
```

如果使用 HTTPS，必须设置：

```bash
AGENT_RELAY_SECURE_COOKIES=1
```

### 5.3 Nginx 配置示例

```nginx
server {
  listen 80;
  server_name agent-relay.example.com;

  location /api/events {
    proxy_pass http://127.0.0.1:3011;
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_buffering off;
    proxy_read_timeout 3600s;
  }

  location /api/ {
    proxy_pass http://127.0.0.1:3011;
  }

  location / {
    root /path/to/Agent-Relay/apps/web/dist;
    try_files $uri /index.html;
  }
}
```

## 6. 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `3011` | API 服务端口 |
| `HOST` | `127.0.0.1` | API 监听地址 |
| `AGENT_RELAY_STATE_FILE` | `.data/state.json` | 状态文件路径 |
| `AGENT_RELAY_ALLOWED_ORIGINS` | `http://localhost:5173` | 允许跨域携带 Cookie 的来源 |
| `AGENT_RELAY_SECURE_COOKIES` | `0` | HTTPS 下设置为 `1` |

如果前端和 API 在同一个域名下，通常不需要改 `AGENT_RELAY_ALLOWED_ORIGINS`。

## 7. 数据与备份

当前所有状态默认在：

```text
Agent-Relay/.data/state.json
```

升级或重启前建议备份：

```bash
cp .data/state.json .data/state.backup.json
```

限制：

1. 状态文件只适合单进程写入
2. 不要同时启动多个 API 实例指向同一个状态文件
3. 事件流不支持多实例广播
4. 还没有数据库迁移体系

## 8. Runtime 部署边界

当前 Runtime Adapter 直接在 API 服务器所在机器上启动 CLI：

```text
API Server -> codex / opencode / claude / codebuddy
```

因此：

1. CLI 必须安装在 API 服务器上
2. CLI 必须已经完成登录或具备执行权限
3. 如果 API 部署在远程服务器，Runtime 也在远程服务器执行，不在用户本机执行
4. Docker 容器内默认没有这些 CLI；当前版本不适合直接容器化运行 Runtime

后续会把 Runtime 拆成 Local Bridge，让执行发生在用户设备或团队设备池上。

## 9. 部署后验收

按以下顺序验证：

1. 打开 Web 页面，确认可以注册 / 登录
2. 创建 Workspace
3. 生成邀请链接，用新浏览器窗口注册第二个用户
4. 确认两个用户都在同一 Workspace
5. 创建 Project 和 Agent
6. 创建 Topic
7. 启动一个已安装的 Runtime
8. 观察 Event Stream 和 Artifact
9. 发起 Handoff，让第二个用户接力
10. 保存 Team Memory

## 10. 不适合当前部署方式的部分

以下能力还没有完成，不能用当前版本直接做生产化承诺：

1. 多实例 API
2. PostgreSQL / Redis
3. 分布式事件总线
4. 远程设备 Runtime 池
5. 审计长期保留/导出（基础审计已实现）
6. 企业 SSO / OIDC
7. 插件市场
8. 自动化 Memory 沉淀
