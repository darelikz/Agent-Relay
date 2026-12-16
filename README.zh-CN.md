<p align="center">
  <img src="logo.svg" alt="Agent Relay 标志" width="80" height="80">
</p>

<h1 align="center">Agent Relay</h1>

<p align="center">多人共享 AI 对话与团队记忆</p>

[English](README.md) · [快速上手](docs/QUICKSTART.md) · [真实协作手册](docs/DEMO.md) · [验收证据](docs/EVIDENCE.md) · [开发路线](docs/ROADMAP.md) · [CSDN 博客](https://blog.csdn.net/dare_kz/article/details/172501320)

多人共享的 Agent 对话：团队成员看到同一份消息和回复，按角色权限直接发送，忙时进入同一队列，下一轮承接已有上下文。

**实验性 Alpha 源码，不是生产就绪版本。** 仅面向单机可信团队，不承诺不可信用户托管。

![团队成员共享真实 Agent 对话，图中为双账号验收示例](docs/media/shared-chat.png)

## 视频演示

**协作工作，约 72 秒：** 多人共享消息、按角色权限直接发送，消息按作者记录、顺序执行，后续提问承接已有上下文。录像使用两个独立登录账号验收。

https://github.com/user-attachments/assets/cc674691-e31b-4132-ac67-5dab152d8105

[下载协作工作 MP4](docs/media/collaboration.zh-CN.mp4)

**团队记忆，约99秒：** 成员提案、管理员审核，以及全新对话中的真实模型复用。

https://github.com/user-attachments/assets/d46a7596-eb20-4fa4-a20d-1afc46056053

[下载团队记忆 MP4](docs/media/team-memory.zh-CN.mp4)

两支视频分别录制/剪辑，中文解说和字幕在独立底栏。操作重录时放慢，成片半速，每章至少18秒，不再快速闪页。上方使用 GitHub 附件地址供主页内嵌播放，同时保留仓库 MP4 下载链接。[素材说明](docs/media/README.md) · [已发布的 CSDN 博客](https://blog.csdn.net/dare_kz/article/details/172501320) · [博客 Markdown 源稿](docs/blog/agent-relay-csdn.md)

> 普通模式会在服务宿主机执行 Agent CLI 和审批通过的 stdio MCP，没有沙箱。只向可信团队开放，不要暴露到不可信网络。

## 直接体验

需要 Node.js >=22.15.1 和 pnpm 10.29.3，在项目目录执行：

```bash
cp .env.example .env
pnpm install --frozen-lockfile
pnpm dev
```

统一使用 `.env.example` 作为配置模板，已有 `.env` 时不要覆盖。启动脚本自动加载根目录 `.env`，终端变量优先；这里只配端口、来源、数据和执行目录。模型 Key 与供应商 URL 仍由 CLI 管理，注册不需要 Key，真实回复需要已认证 CLI。详见 [环境与模型配置](docs/CONFIGURATION.md)。

打开 http://localhost:5173，先注册自己的账号，创建 Workspace，再创建 Agent、Project 和 Topic。没有默认账号、预置任务或固定输出。配置至少一种真实 CLI 后启动 Run。逐步操作见 [从创建账号开始的快速使用](docs/QUICKSTART.md)。

Member 可在同一 Topic 直接发送，不需要先接受 Handoff。真实 CLI 在 API 所在机器执行，模型 `default` 使用 CLI 默认模型；应用提供有界对话上下文，不是原生 CLI 会话迁移。模拟入口已移除，旧数据和兼容操作保留。

容器配置已提供，**尚缺 Docker 启动和持久卷验收**：

```bash
docker compose up --build agent-relay
# 普通：http://localhost:3011，不默认挂载宿主 CLI 凭据
```

## 当前状态

本地注册登录、租户权限、Run 终态/停止/恢复、接力取消与竞争、MCP 请求审批、人工记忆审核与注入、邀请撤销、Agent 编辑和审计已验收。六种可编辑 Agent 模板保留，执行只走真实 Runtime。

真实OpenCode的双独立可见浏览器聊天、新Topic记忆复用已经通过；Codex有历史顺序成功，但最近共享聊天未在时限内返回正文，不算通过。Claude本机认证失败，CodeBuddy尚无真实验收。记忆库支持搜索/筛选/回复转草稿和管理员审核。原生部署与备份恢复通过，Docker/TLS/远程CI和独立审查待完成。详见 [证据表](docs/EVIDENCE.md)，不宣称生产就绪。

Topic 完成/归档、讨论、通知、成本面板、回放、自动记忆提取、语义检索、沙箱和多实例尚未实现。Plugin 旧记录兼容保留，新注册/绑定拒绝，不执行。

## 系统架构

成员分别登录，在同一个 Topic 参与对话。API 校验权限并将请求排队，轮到执行时组装成功历史和已审核记忆，再启动宿主机 CLI。结果先保存，随后通知在线成员刷新。

![当前实现架构：多人工作台、授权 API、Topic 队列、上下文构建、真实 CLI 和持久化刷新](docs/media/architecture.png)

[当前架构、对话时序与记忆流程](docs/ARCHITECTURE.md) · [AgentScope 接入评估：方案尚未实施](docs/AGENTSCOPE_EVALUATION.md)

### 共享对话时序

同一 Topic 每次只运行一个请求。SSE 只发变更通知，浏览器再读取授权状态；每轮独立启动 CLI，由应用补入有限的成功历史。

![共享对话时序：提交、持久化、CLI 执行与授权状态刷新](docs/media/shared-conversation-flow.png)

[查看可缩放时序图](docs/media/shared-conversation-flow.svg)

### 团队记忆流程

成员提交草稿，Owner/Admin 批准或拒绝。后续请求只选择已发布且符合 Agent 记忆策略的内容，当前使用规则筛选，没有语义检索。

![团队记忆流程：草稿、人工审核、策略筛选与执行输入](docs/media/team-memory-flow.png)

[查看可缩放记忆流程图](docs/media/team-memory-flow.svg)

这些图说明当前实现，不是新增运行验收。当前没有沙箱、外部数据库、多实例协调或已实现的 AgentScope worker。

## 开发和贡献

实际技术栈：React、Vite、TypeScript、Node内置HTTP、单进程JSON存储和应用内FIFO。测试命令见 [TESTING](TESTING.md) 与 [贡献指南](CONTRIBUTING.md)。资源和团队管理有独立页面，支持前进后退。

`pnpm prepare:github`只生成本地公开源码包，不上传。排除本机数据、原始验收、凭据、内部历史材料和旧vendor资源，原文件仍本地保留；详见 [发布检查](docs/PUBLICATION.md)。

许可证：[MIT](LICENSE)，依赖与素材边界见 [第三方说明](THIRD_PARTY_NOTICES.md)。
