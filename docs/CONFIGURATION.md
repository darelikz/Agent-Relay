# 环境与模型配置

## 两类配置不要混淆

根目录的`.env.example`和`.env.sample`内容相同，任选一个复制为`.env`。标准拼写是`sample`，不创建`.env.samlpe`。

```bash
cp .env.example .env
pnpm install --frozen-lockfile
pnpm dev
```

`pnpm dev`和`pnpm start`会加载根目录`.env`，已经导出的终端环境变量优先。不使用新依赖，采用Node的环境文件解析。真实`.env`、私钥和CLI配置不能提交GitHub。直接运行其他底层脚本、CLI或服务器入口时，不保证自动读取这个文件。

## 应用参数

| 参数 | 默认/示例 | 作用 |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | API监听地址，默认仅本机 |
| `PORT` | `3011` | API端口 |
| `AGENT_RELAY_WEB_PORT` | `5173` | 开发Web端口 |
| `AGENT_RELAY_STATE_FILE` | `.data/state.json` | 状态位置，相对项目根目录 |
| `AGENT_RELAY_ALLOWED_ORIGINS` | `http://localhost:5173` | 允许写请求的浏览器来源，必须与访问地址一致 |
| `AGENT_RELAY_SECURE_COOKIES` | `0` | HTTPS验证后设为`1` |
| `AGENT_RELAY_RUNTIME_CWD` | 已存在的绝对路径 | CLI执行工作目录，默认项目根目录 |
| `AGENT_RELAY_MCP_ALLOWED_COMMANDS` | `node,npx,bunx` | MCP命令白名单，只添加可信命令 |

开发端口改变时，也要改`ALLOWED_ORIGINS`。API端口改变时，在`.env`另设`AGENT_RELAY_API_URL=http://127.0.0.1:新端口`，供Vite代理使用。`pnpm start`从API同时提供静态Web，应先`pnpm build`，并把来源设为`http://127.0.0.1:3011`。示例不是公网生产配置，不要直接把监听地址改成全网开放。

## 大模型认证在哪里

Agent Relay当前是**已有Agent CLI的团队协作层**，不是统一OpenAI-compatible API客户端。注册、团队和资源创建不需要Key；让助手生成回复需要配置至少一种真实CLI。网页的模型值`default`使用CLI自身默认模型；显式模型名称必须符合该CLI的命名格式。

| Runtime | 宿主命令 | 认证/模型配置 |
| --- | --- | --- |
| Codex | `codex` | Codex CLI自身的登录或供应商配置 |
| OpenCode | `opencode` | OpenCode供应商认证和`opencode.json/jsonc` |
| Claude Code | `claude` | Claude Code自身登录/认证配置 |
| CodeBuddy | `codebuddy` | CodeBuddy CLI自身配置 |

例如OpenCode：按[官方供应商说明](https://opencode.ai/docs/providers/)连接供应商，按[配置说明](https://opencode.ai/docs/config/)设置默认模型。先在正常终端运行：

```bash
opencode --version
opencode run "Reply with READY only. Do not use tools or modify files."
```

第二条会真实调用模型，可能消耗额度。收到正文后，从同一个终端启动`pnpm dev`，让服务继承CLI环境，再在网页选OpenCode。版本探测成功不保证认证、模型、额度和工具权限成功。

如果CLI支持从环境变量读取Key，可以在启动服务的终端配置；也可以按其文档存入自身认证文件。Agent Relay不规定一个通用`API_KEY`或`BASE_URL`，不能靠把未知字段填进`.env`就宣称模型已连接。不要把真实Key贴进聊天、Issue或博客；所有用户目前共用服务宿主CLI环境，不是每用户独立凭据。

## 参考开源项目的做法

- [Dify环境示例](https://github.com/langgenius/dify/blob/main/docker/.env.example)：只列需要配置的参数，并明确默认值与覆盖关系。
- [LobeHub环境示例](https://github.com/lobehub/lobehub/blob/main/.env.example)：它本身实现模型供应商接口，所以有供应商Key/URL；Agent Relay不直接照搬这些字段。
- [OpenCode配置](https://opencode.ai/docs/config/)：CLI配置、供应商认证和模型归CLI管理。

以上参考于2026-12-15；外部主分支会变化。本文只借鉴配置组织方式，不暗示功能等价或依赖这些平台运行。
