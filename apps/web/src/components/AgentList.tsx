import type { AgentProfile } from '@agent-relay/core';
import { EmptyState } from './Primitives';

interface AgentListProps {
  agents: AgentProfile[];
  onAgentSelect: (id: string) => void;
  selectedAgentId: string;
  onEdit?: (agent: AgentProfile) => void;
}

export function AgentList({ agents, onAgentSelect, selectedAgentId, onEdit }: AgentListProps) {
  if (agents.length === 0) {
    return (
      <EmptyState
        description="先创建 Agent Profile，再创建 Topic。Skill 和 MCP 可以稍后绑定。"
        title="还没有 Agent"
      />
    );
  }

  return (
    <ul className="agent-list">
      {agents.map((agent) => {
        const selected = agent.id === selectedAgentId;
        const capabilityCount = agent.plugins.length + agent.skills.length + agent.mcp.length;
        return (
          <li className={selected ? 'selected' : ''} key={agent.id}>
            <div>
              <strong>{agent.name}</strong>
              <span>{agent.description || '--'}</span>
              <small>
                模型 {agent.model} · 记忆 {agent.memoryPolicy} · 绑定能力 {capabilityCount}
              </small>
            </div>
            <button onClick={() => onAgentSelect(agent.id)} type="button">
              {selected ? '当前 Agent' : '使用 Agent'}
            </button>
            {onEdit ? <button type="button" onClick={() => onEdit(agent)}>编辑 Agent</button> : null}
          </li>
        );
      })}
    </ul>
  );
}
