# Agent Relay 博客发布素材

主稿：[agent-relay-csdn.md](agent-relay-csdn.md)。本清单不属于文章正文。

仓库：[darelikz/Agent-Relay](https://github.com/darelikz/Agent-Relay)。已发布文章：[CSDN](https://blog.csdn.net/dare_kz/article/details/172501320)。本次更新的是本地文稿，尚未提交 CSDN 发布。

## 封面与正文图片

| 位置 | 本地素材 | 处理 |
| --- | --- | --- |
| 封面与开头 | [agent-relay-logo.png](../media/agent-relay-logo.png) | 由现有 logo.svg 渲染，白底方图；用于封面，避免平台不支持 SVG 上传 |
| 当前代码的架构 | [architecture.png](../media/architecture.png) | 当前实现总览，上传原图，允许读者点击放大 |
| 第 1 节，图 1 | [shared-chat.png](../media/shared-chat.png) | 两个独立浏览器账号的共享对话实测 |
| 第 1 节，图 2 | [collaboration-preview.png](../media/collaboration-preview.png) | 另一批次的双端聊天状态 |
| 第 2 节，时序图 | [shared-conversation-flow.png](../media/shared-conversation-flow.png) | 请求提交、执行、持久化与授权刷新；纵向是顺序，不是耗时 |
| 第 3 节，记忆流程图 | [team-memory-flow.png](../media/team-memory-flow.png) | 人工审核后按策略选入后续请求 |
| 第 3 节，图 3 | [shared-memory.png](../media/shared-memory.png) | 双端审核发布实测 |
| 第 3 节，图 4 | [team-memory-preview.png](../media/team-memory-preview.png) | 另一批次的审核状态 |

三张技术图依据公开源码提交 `577e67ecde601a557fa5e2ee1bd3e3fc3aa3b519` 绘制，PNG/SVG 成对保留；图的检查不等于新增模型验收。架构说明见 [ARCHITECTURE.md](../ARCHITECTURE.md)。旧的生成式横版封面保留，但不再用于本次封面。

四张实测图属于不同批次，时间与代号不同，不应描述为同一次操作。A/B 与双窗口是现有验收示例，不是产品参与人数上限；三名及以上成员的完整并发验收尚未完成。画面中的账号与代号是测试资料，不是默认账号。

## 视频外链

- [协作工作录像](https://github.com/user-attachments/assets/cc674691-e31b-4132-ac67-5dab152d8105)
- [团队记忆录像](https://github.com/user-attachments/assets/d46a7596-eb20-4fa4-a20d-1afc46056053)

两条用户提供的可播放附件链接已写入主稿，作为普通外链打开，不依赖 CSDN 视频上传或内嵌播放器。平台若拦截外链，可保留仓库地址，让读者从 README 查看；本地 MP4 与字幕不删。

## 更新 CSDN

1. 保留编辑器中已经上传成功的四张实测图片地址，不要用本地相对地址覆盖。
2. 上传 logo PNG 和三张技术图，把主稿对应的 `../media/` 图片地址换成平台返回的地址。封面选择 logo。
3. 合并新增架构章节、时序说明、记忆流程、AgentScope 评估及两条视频外链。AgentScope 方案尚未实施，不改写成已支持功能。
4. 预览检查八张图片、图注和两条外链，再发布。若正文自动显示封面，可去掉开头重复的 logo。删除末尾发布备忘注释。

## 公众号副本

同目录石墨极简风 HTML 与带复制按钮预览，来自同一 Markdown。图片和视频外链保留，公众号需自行上传图片；外链是否可跳转以目标平台实际规则为准。不加入虚构署名或体验。

- 正文：`agent-relay-csdn_排版_石墨极简风(graphite-minimal).html`
- 预览：`agent-relay-csdn_排版_石墨极简风(graphite-minimal)_预览.html`

文章保留原有返工经历，新增说明只写代码和官方文档支持的行为。没有添加团队规模、效率提升或未经验证的 AgentScope 收益，不对 AI 检测器分数作承诺。

公开文件检查范围见 [PUBLIC_PRIVACY.md](../PUBLIC_PRIVACY.md)。不修改 LICENSE 署名或 Git 提交历史。
