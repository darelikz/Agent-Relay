import { useState } from 'react';
import type { PublicCapability as Capability, McpToolCallRequest, Topic } from '@agent-relay/core';
import { EmptyState, Field, SectionCard } from './Primitives';
import { formatTime } from '../lib/ui';

interface McpToolCallManagerProps {
  actionPending: string | null;
  capabilities: Capability[];
  canRequest: boolean;
  canReview: boolean;
  currentUserId?: string;
  onApprove: (requestId: string) => void;
  onExecute: (requestId: string) => void;
  onReject: (requestId: string) => void;
  onRequest: (input: {
    capabilityId: string;
    toolName: string;
    args: Record<string, unknown>;
    topicId: string;
  }) => void;
  onSelectedTopicIdChange: (topicId: string) => void;
  requests: McpToolCallRequest[];
  selectedTopicId: string;
  topics: Topic[];
  userById: Map<string, { id: string; name: string; email: string }>;
}

const statusLabels: Record<string, string> = {
  pending: '待审批',
  approved: '已批准',
  rejected: '已拒绝',
  running: '调用中',
  succeeded: '已返回',
  failed: '调用失败',
};

const parseArguments = (value: string): Record<string, unknown> | undefined => {
  const trimmed = value.trim();
  if (!trimmed) return {};
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return undefined;
    return parsed as Record<string, unknown>;
  } catch {
    return undefined;
  }
};

export function McpToolCallManager({
  actionPending,
  capabilities,
  canRequest,
  canReview,
  currentUserId,
  onApprove,
  onExecute,
  onReject,
  onRequest,
  onSelectedTopicIdChange,
  requests,
  selectedTopicId,
  topics,
  userById,
}: McpToolCallManagerProps) {
  const [argumentDrafts, setArgumentDrafts] = useState<Record<string, string>>({});
  const [argumentErrors, setArgumentErrors] = useState<Record<string, string>>({});
  const mcpCapabilities = capabilities.filter(
    (capability) => capability.kind === 'mcp' && capability.config?.mcp,
  );
  const calls = [...requests].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <SectionCard
      description="在 Topic 现场发起 MCP tools/call：先请求，再由 Owner / Admin 审批，执行结果会写回事件流。"
      title="MCP 工具调用"
    >
      {topics.length === 0 ? (
        <EmptyState
          description="先创建 Topic。工具调用必须挂在一个任务现场，团队才能观察过程和结果。"
          title="还没有 Topic"
        />
      ) : (
        <Field hint="请求会记录发起人、审批人和执行结果，并出现在该 Topic 的事件流里。" label="目标 Topic">
          <select
            onChange={(event) => onSelectedTopicIdChange(event.target.value)}
            value={selectedTopicId}
          >
            {topics.map((topic) => (
              <option key={topic.id} value={topic.id}>
                {topic.title}
              </option>
            ))}
          </select>
        </Field>
      )}

      {canRequest && topics.length > 0 ? (
        mcpCapabilities.length === 0 ? (
          <EmptyState
            description="先注册 MCP Capability 并执行工具发现，然后才能发起调用。"
            title="还没有可调用的 MCP"
          />
        ) : (
          <ul className="mcp-call-form-list">
            {mcpCapabilities.map((capability) => {
              const tools = capability.config?.mcp?.enabledTools ?? [];
              if (tools.length === 0) {
                return (
                  <li key={capability.id}>
                    <strong>{capability.name}</strong>
                    <span>还没有发现工具。</span>
                  </li>
                );
              }
              return tools.map((toolName) => {
                const draftKey = `${capability.id}:${toolName}`;
                const draft = argumentDrafts[draftKey] ?? '{}';
                const disabled = !selectedTopicId || actionPending === `request-mcp-${draftKey}`;
                return (
                  <li key={draftKey}>
                    <div>
                      <strong>{toolName}</strong>
                      <span>{capability.name}</span>
                    </div>
                    <textarea
                      aria-label={`${toolName} 参数 JSON`}
                      onChange={(event) => {
                        setArgumentDrafts((previous) => ({
                          ...previous,
                          [draftKey]: event.target.value,
                        }));
                        setArgumentErrors((previous) => ({ ...previous, [draftKey]: '' }));
                      }}
                      placeholder={'例如：\n{"message":"hello"}'}
                      value={draft}
                    />
                    {argumentErrors[draftKey] ? (
                      <span className="field-error">{argumentErrors[draftKey]}</span>
                    ) : null}
                    <button
                      disabled={disabled}
                      onClick={() => {
                        const args = parseArguments(draft);
                        if (!args) {
                          setArgumentErrors((previous) => ({
                            ...previous,
                            [draftKey]: '参数必须是 JSON 对象，例如 {"message":"hello"}。',
                          }));
                          return;
                        }
                        onRequest({ capabilityId: capability.id, toolName, args, topicId: selectedTopicId });
                      }}
                      type="button"
                    >
                      {actionPending === `request-mcp-${draftKey}` ? '正在请求…' : '请求调用'}
                    </button>
                  </li>
                );
              });
            })}
          </ul>
        )
      ) : null}

      {calls.length === 0 ? (
        <EmptyState description="发起调用后，这里会显示审批队列、执行状态和返回结果。" title="还没有调用请求" />
      ) : (
        <ul className="mcp-call-list">
          {calls.map((request) => {
            const capability = capabilities.find((item) => item.id === request.capabilityId);
            const requester = userById.get(request.requestedBy);
            const reviewer = request.reviewedBy ? userById.get(request.reviewedBy) : undefined;
            return (
              <li key={request.id}>
                <div className="mcp-call-header">
                  <strong>
                    {capability?.name ?? '--'} / {request.toolName}
                  </strong>
                  <span className={`status-pill status-${request.status}`}>
                    {statusLabels[request.status] ?? request.status}
                  </span>
                </div>
                <div className="mcp-call-meta">
                  <span>发起：{requester?.name ?? request.requestedBy}</span>
                  {reviewer ? <span>审批：{reviewer.name}</span> : null}
                  <time>{formatTime(request.createdAt)}</time>
                  {request.requestedBy === currentUserId ? <span>我发起</span> : null}
                </div>
                <code>{JSON.stringify(request.arguments, null, 2)}</code>
                {request.result ? <pre>{request.result}</pre> : null}
                {request.error ? <span className="field-error">{request.error}</span> : null}
                {canReview && request.status === 'pending' ? (
                  <div className="mcp-call-actions">
                    <button
                      disabled={actionPending === `approve-mcp-${request.id}`}
                      onClick={() => onApprove(request.id)}
                      type="button"
                    >
                      批准
                    </button>
                    <button
                      disabled={actionPending === `reject-mcp-${request.id}`}
                      onClick={() => onReject(request.id)}
                      type="button"
                    >
                      拒绝
                    </button>
                  </div>
                ) : null}
                {canReview && request.status === 'approved' ? (
                  <div className="mcp-call-actions">
                    <button
                      className="button-primary"
                      disabled={actionPending === `execute-mcp-${request.id}`}
                      onClick={() => onExecute(request.id)}
                      type="button"
                    >
                      {actionPending === `execute-mcp-${request.id}` ? '正在执行…' : '执行 tools/call'}
                    </button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </SectionCard>
  );
}
