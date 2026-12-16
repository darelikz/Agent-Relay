# 从创建 GitHub 仓库到首次 Push

本指南适用于当前尚未初始化 Git 的 Agent Relay 项目。命令由维护者确认后手动执行；编写指南不代表已创建仓库、提交或推送。

## 1. 在 GitHub 创建空仓库

登录 [GitHub 新建仓库页面](https://github.com/new)：

1. **Owner** 选择自己的账号或组织。
2. **Repository name** 填 `Agent-Relay`。
3. **Description** 可填 `多人共享 AI 对话与团队记忆的实验性协作工具`。
4. 初次发布建议选择 **Private**，检查上传内容和 Actions 后再转 Public。已经确认内容可公开时，也可直接选 Public。
5. 不勾选 **Add a README file**，不添加 `.gitignore` 或 License。项目已有这些文件，远端保持空仓库可以避免首次推送发生历史冲突。
6. 点击 **Create repository**，在 Quick setup 中选择 HTTPS，复制仓库地址。格式类似 `https://github.com/YOUR_USERNAME/Agent-Relay.git`；`YOUR_USERNAME` 必须换为真实 GitHub 用户名，不从博客账号推断。

GitHub 的仓库就是这里的项目，不需要另外创建 GitHub Projects 看板。

## 2. 准备终端认证

先检查 Git：

```bash
git --version
```

如果 macOS 提示需要 Command Line Tools，按系统提示安装后再继续。

推荐通过 GitHub CLI 登录。当前工作环境未找到 `gh`，已安装 Homebrew 时可执行：

```bash
brew install gh
gh auth login
```

选择 `GitHub.com`、`HTTPS`，允许 Git 使用该认证，再选择浏览器登录。根据终端提示在浏览器完成授权，最后检查：

```bash
gh auth status
```

没有 Homebrew 时，使用 [GitHub CLI 官方安装说明](https://cli.github.com/)中的安装方式。GitHub 账号密码不能用作 HTTPS Git 密码；不使用 `gh` 时需要配置凭据管理器、Token 或 SSH。不要把 Token 写进仓库地址或文档，也不要在聊天里发送 Token。

## 3. 在本项目初始化 Git

```bash
cd /path/to/Agent-Relay
git init -b main
```

将 `/path/to/Agent-Relay` 换成项目实际路径。公开文档使用占位路径，避免带入维护者的私人目录。

为这个仓库单独设置提交身份，替换示例值后执行：

```bash
git config user.name "YOUR_PUBLIC_NAME"
git config user.email "YOUR_GITHUB_NOREPLY_EMAIL"
```

若不希望公开真实邮箱，在 GitHub **Settings → Emails** 开启邮箱隐私，复制页面给出的完整 `noreply` 地址。不要自行猜测地址格式。以上配置不带 `--global`，不会改其他仓库的身份。

提交姓名和邮箱会进入 Git 历史；以后转 Public 时也会公开。现有 `LICENSE` 包含 Kratos 版权署名，需确认可保留，不能把它当成凭据随意删除。

## 4. 提交前检查

```bash
pnpm verify:publication
pnpm verify:privacy
git status --short
git add --dry-run .
```

检查 dry-run 列表。当前 `.gitignore` 排除了依赖、构建产物、真实环境文件、运行数据、原始验收资料和内部历史文档。提交中应有源码、测试、`pnpm-lock.yaml`、README、许可证、配置模板和选定图文素材；不应有：

- `node_modules/`、`.pnpm-store/`、`dist/`、`.release/`。
- `.data/`、`.acceptances/`、真实 `.env` 或 CLI 凭据。
- `tasks/`、`docs/antigravity/`、历史内部材料。
- 私有 Key、客户资料、真实密码或邀请 Token。

`.env.example` 是唯一的非秘密配置模板，应当提交；真实 `.env` 不提交。测试代码中有标明用途的虚构账号，不等于真实凭据。不要使用 `git add -f` 绕过忽略规则。扫描只覆盖已定义的模式和选定文件，仍需人工看一遍提交内容。

确认列表后暂存并复查：

```bash
git add .
git diff --cached --stat
git diff --cached --name-only
git diff --cached
```

最后一条输出较长，按 `q` 退出。发现不该提交的新增文件时，先停止提交，补充忽略规则并移出暂存区，再重新检查。不要用 `reset --hard` 清理工作目录。

首次发布还可重新跑基础检查：

```bash
pnpm test
pnpm test:tooling
pnpm typecheck
pnpm build
```

## 5. 创建首次提交并 Push

```bash
git commit -m "feat: initial experimental Agent Relay source"
git remote add origin https://github.com/YOUR_USERNAME/Agent-Relay.git
git remote -v
git push -u origin main
```

将 `YOUR_USERNAME` 换为仓库实际 Owner。`git remote -v` 应显示刚才在 GitHub 复制的地址；`-u` 为本地 main 设置远端跟踪，之后可直接 `git push`。

如果报 `remote origin already exists`，先运行 `git remote -v`，确认现有地址；确实需要更换时用 `git remote set-url origin ACTUAL_URL`。如果报 `non-fast-forward`，通常是远端已有初始化提交，先检查远端内容，不要使用强推覆盖。认证失败时检查 `gh auth status`、仓库权限和远端地址。

## 6. 上传后在 GitHub 检查

1. 刷新仓库 **Code** 页面，确认 README、中文 README 和 [已发布博客](https://blog.csdn.net/dare_kz/article/details/172501320)链接正常。
2. 检查源码目录、两份环境模板、许可证和媒体；确认没有数据、原始日志、真实 `.env`、依赖或内部文档。
3. 打开 **Actions**，查看首次 CI 的实际结果。红色失败应打开对应日志排查，不能把本地通过当成远程通过。
4. 在仓库 **About** 中填写简介；Website 可以填已发布博客地址，Topics 可选 `ai`、`collaboration`、`typescript`、`react`。
5. 以 Public 仓库发布时，按仓库当前界面启用适用的安全功能，并补齐 SECURITY 中的私有漏洞反馈渠道。

若先建 Private，确认后进入 **Settings → General → Danger Zone → Change repository visibility** 转 Public。转公开会让源码和 Git 历史被他人访问，检查完成再操作。

当前仍应标注 Experimental Alpha。首次上传源码不等于生产部署或正式稳定 Release；Docker、远程 CI、独立审查等边界仍按证据文档说明。

## 7. 后续更新

```bash
git status
git add README.md README.zh-CN.md
git diff --cached
git commit -m "docs: update project documentation"
git push
```

按实际修改的文件选择暂存内容，涉及代码时先运行相应测试。不要把每次更新都变成一次不检查内容的 `git add .`。

参考：[GitHub 官方的本地代码导入指南](https://docs.github.com/en/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github)。
