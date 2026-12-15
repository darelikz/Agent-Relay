import type { PublicUser } from '../types';

export const runtimeOptions = [
  { value: 'codex', label: 'Codex' },
  { value: 'opencode', label: 'OpenCode' },
  { value: 'claude-code', label: 'Claude Code' },
  { value: 'codebuddy', label: 'CodeBuddy' },
] as const;

export const authErrorMessages: Record<string, string> = {
  email_already_registered: '这个邮箱已经注册。请改用登录，或换一个邮箱。',
  invalid_credentials: '邮箱或密码不正确。请确认后重新输入。',
  invalid_invitation: '邀请码无效，可能已使用或已过期。请联系 Workspace 管理员重新生成。',
  invalid_registration: '注册信息不完整：姓名、邮箱和至少 8 位密码都是必填。',
  invitation_already_used: '邀请码已被使用。请联系管理员生成新的邀请。',
  too_many_attempts: '尝试次数过多。请稍后再试。',
};

export const apiErrorMessages: Record<string, string> = {
  invalid_conversation_message: '请填写消息，选择 Runtime。消息不超过 20000 字符。',
  request_conflict: '这次请求的重试内容不一致，请检查消息后重新发送。',
  conversation_queue_full: '当前对话排队已满，请等待或撤回自己的排队消息。',
  conversation_request_not_found: '请求不存在或不在当前对话中。',
  conversation_request_not_queued: '消息已开始执行或已结束，不能撤回。',
  plugin_not_supported: 'Plugin 执行器尚未实现。请使用 Skill 或 MCP。',
  run_already_active: '当前 Topic 已有活动 Run，请先停止或等待结束。',
  handoff_conflict: '当前接力或 Run 状态不允许转交，请刷新后重试。',
  handoff_not_pending: '这个接力已接受或取消。',
  invalid_handoff_target: '请选择同团队的可操作成员。',
  untrusted_origin: '请求来源未被服务允许。',
  invalid_runtime_directory: 'Runtime 执行目录不可访问，请联系管理员。',
  invitation_not_pending: '邀请已使用、过期或撤销。',
  invalid_json: '请求内容不是有效 JSON。',
  invalid_body: '请求内容必须是 JSON 对象。',
  body_too_large: '请求内容超过大小限制。',
  internal_error: '服务处理失败，操作未确认成功。请重试或查看服务日志。',
  forbidden: '当前角色没有权限执行这个操作。',
  invalid_topic: '请选择 Project、Agent，并填写 Topic 标题。',
  invalid_project: '请填写 Project 名称。',
  invalid_agent: '请填写 Agent 名称、模型，并选择记忆范围。',
  invalid_capability: '请填写能力名称和描述，并选择类型。',
  mcp_command_not_allowed: 'MCP 启动命令不在允许列表内。默认允许 node、npx 和 bunx。',
  mcp_capability_not_found: 'MCP Capability 不存在或已不在当前 Workspace。',
  mcp_discovery_failed: 'MCP 工具发现失败。请检查启动命令、参数和 MCP Server 日志。',
  invalid_mcp_tool_call: '请选择 Topic、MCP Capability 和工具，并输入 JSON 对象参数。',
  mcp_tool_not_enabled: '这个工具没有在当前 MCP Capability 的启用清单里。',
  mcp_tool_call_not_found: '工具调用请求不存在或已不在当前 Workspace。',
  mcp_tool_call_not_pending: '这个请求已经审批过，不能重复审批。',
  mcp_tool_call_not_approved: '只有已批准且未执行的请求可以执行。',
  mcp_tool_call_not_created: '工具调用请求创建失败，请确认 Topic 和工具归属。',
  mcp_tool_call_failed: 'MCP tools/call 执行失败。请查看请求详情里的错误信息。',
  invalid_memory: '请填写记忆标题和内容，并选择 Workspace 或 Project 范围。',
  memory_not_found: '记忆不存在或已不在当前 Workspace。',
  memory_not_draft: '只有待审核记忆可以发布或拒绝。',
  invalid_member: '请填写成员邮箱并选择角色。',
  agent_not_found: 'Topic 关联的 Agent 不存在或已不在当前 Workspace。请重新选择 Agent 后再启动。',
  invalid_role: '请选择角色。',
  last_owner_required: 'Workspace 必须保留至少一个 Owner。',
  member_not_found: '成员不存在或已不在当前 Workspace。',
  no_workspace: '你还不属于任何 Workspace。请先创建或接受邀请。',
  not_topic_operator: '只有当前 Operator 可以启动或转交 Topic。',
  owner_role_requires_owner: '只有 Owner 可以管理 Owner 角色。',
  topic_not_found: 'Topic 不存在或已不在当前 Workspace。',
  user_not_found: '这个邮箱还不是注册用户。请先发送邀请链接。',
  workspace_not_found: 'Workspace 不存在或你没有访问权限。',
};

export interface AuthMeResponse {
  user: PublicUser;
  workspace: { id: string; role: string } | null;
  workspaces?: Array<{ id: string; name: string; role: string }>;
}

export interface AuthResponse {
  user: PublicUser;
}

export type Pane = 'overview' | 'workbench' | 'resources' | 'members';

export const describeError = (error: unknown, fallback: string): string => {
  const code = error instanceof Error ? error.message : '';
  return apiErrorMessages[code] ?? authErrorMessages[code] ?? fallback;
};

export const formatTime = (value?: string): string => {
  if (!value) return '--';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '--' : date.toLocaleString('zh-CN', { hour12: false });
};

export const memoryScopeLabels: Record<string, string> = {
  private: 'Private',
  project: 'Project',
  topic: 'Topic',
  workspace: 'Workspace',
};

