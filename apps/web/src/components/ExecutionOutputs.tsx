import type { Artifact, RunEvent } from '@agent-relay/core';
import { formatTime } from '../lib/ui';
import { EmptyState } from './Primitives';

const eventLabels: Record<string, string> = {
  memory_injected: '团队记忆注入',
  memory_reviewed: '团队记忆审核',
  memory_saved: '团队记忆草稿',
  tool_call_requested: '工具调用请求',
  tool_call_approved: '工具调用批准',
  tool_call_rejected: '工具调用拒绝',
  tool_called: '工具调用执行',
  tool_result: '工具调用结果',
  tool_failed: '工具调用失败',
};

export function EventList({ events }: { events: RunEvent[] }) {
  if (events.length === 0) {
    return <EmptyState description="启动 Run 后，这里会显示 Agent 的事件流和接力记录。" title="还没有执行事件" />;
  }

  return (
    <ol className="event-list">
      {events.map((event) => (
        <li key={event.id}>
          <strong>{eventLabels[event.type] ?? event.type}</strong>
          <span>{event.content}</span>
          <time>{formatTime(event.createdAt)}</time>
        </li>
      ))}
    </ol>
  );
}

export function ArtifactList({ artifacts }: { artifacts: Artifact[] }) {
  if (artifacts.length === 0) {
    return <EmptyState description="Run 完成后，自动生成的输出会出现在这里。" title="还没有 Artifact" />;
  }

  return (
    <ul className="artifact-list">
      {artifacts.map((artifact) => (
        <li key={artifact.id}>
          <strong>{artifact.name}</strong>
          <span>{artifact.content}</span>
          <time>{formatTime(artifact.createdAt)}</time>
        </li>
      ))}
    </ul>
  );
}
