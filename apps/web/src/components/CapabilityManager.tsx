import { useState } from 'react';
import type { PublicCapability as Capability } from '@agent-relay/core';
import { EmptyState, Field, SectionCard } from './Primitives';

interface CapabilityManagerProps {
  actionPending: string | null;
  capabilities: Capability[];
  canManageCapabilities: boolean;
  newCapabilityArgs: string;
  newCapabilityCommand: string;
  newCapabilityDescription: string;
  newCapabilityInstructions: string;
  newCapabilityKind: string;
  newCapabilityName: string;
  onNewCapabilityArgsChange: (value: string) => void;
  onNewCapabilityCommandChange: (value: string) => void;
  onNewCapabilityDescriptionChange: (value: string) => void;
  onNewCapabilityInstructionsChange: (value: string) => void;
  onNewCapabilityKindChange: (value: string) => void;
  onNewCapabilityNameChange: (value: string) => void;
  onDiscoverMcpTools: (capabilityId: string) => void;
  onSubmit: (args: string[]) => void;
}

const parseArgs = (value: string): string[] => {
  const trimmed = value.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[')) {
    return JSON.parse(trimmed) as string[];
  }
  return trimmed.match(/"[^"]+"|\S+/g)?.map((arg) => arg.replace(/^"|"$/g, '')) ?? [];
};

const describeMcpConfig = (capability: Capability): string => {
  const config = capability.config?.mcp;
  if (!config) return '未配置连接';
  if (!config.command) return '连接由 Workspace 管理员维护';
  return `${config.command}${config.args?.length ? ` ${config.args.join(' ')}` : ''}`;
};

export function CapabilityManager({
  actionPending,
  capabilities,
  canManageCapabilities,
  newCapabilityArgs,
  newCapabilityCommand,
  newCapabilityDescription,
  newCapabilityInstructions,
  newCapabilityKind,
  newCapabilityName,
  onNewCapabilityArgsChange,
  onNewCapabilityCommandChange,
  onNewCapabilityDescriptionChange,
  onNewCapabilityInstructionsChange,
  onNewCapabilityKindChange,
  onNewCapabilityNameChange,
  onDiscoverMcpTools,
  onSubmit,
}: CapabilityManagerProps) {
  const isMcp = newCapabilityKind === 'mcp';
  const isSkill = newCapabilityKind === 'skill';
  const [argsError, setArgsError] = useState('');
  const formDisabled =
    actionPending === 'create-capability' ||
    !newCapabilityName.trim() ||
    !newCapabilityDescription.trim() ||
    (isMcp && !newCapabilityCommand.trim());

  return (
    <SectionCard description="Capability 是 Workspace 内可复用的插件、技能和 MCP 连接。" title="Capability">
      {canManageCapabilities ? (
        <form
          className="resource-form"
          onSubmit={(event) => {
            event.preventDefault();
            try {
              onSubmit(parseArgs(newCapabilityArgs));
              setArgsError('');
            } catch {
              setArgsError('启动参数格式错误。多个参数请用空格分隔，或输入 JSON 字符串数组。');
            }
          }}
        >
          <div className="form-grid">
            <Field label="类型">
              <select
                onChange={(event) => onNewCapabilityKindChange(event.target.value)}
                value={newCapabilityKind}
              >
                <option value="skill">Skill</option>
                <option value="mcp">MCP</option>
              </select>
            </Field>
            <Field label="名称">
              <input
                onChange={(event) => onNewCapabilityNameChange(event.target.value)}
                placeholder="例如：文档检索"
                value={newCapabilityName}
              />
            </Field>
          </div>
          <Field label="描述">
            <textarea
              onChange={(event) => onNewCapabilityDescriptionChange(event.target.value)}
              placeholder="说明这个能力能做什么、什么时候使用。"
              value={newCapabilityDescription}
            />
          </Field>
          {isSkill ? (
            <Field label="Skill 使用说明">
              <textarea
                onChange={(event) => onNewCapabilityInstructionsChange(event.target.value)}
                placeholder="写入 Agent 需要遵循的具体方法、边界和输出格式。"
                value={newCapabilityInstructions}
              />
            </Field>
          ) : null}
          {isMcp ? (
            <div className="form-grid">
              <Field label="MCP 启动命令">
                <input
                  onChange={(event) => onNewCapabilityCommandChange(event.target.value)}
                  placeholder="node / npx / bunx"
                  value={newCapabilityCommand}
                />
              </Field>
              <Field label="启动参数">
                <input
                  onChange={(event) => {
                    onNewCapabilityArgsChange(event.target.value);
                    setArgsError('');
                  }}
                  placeholder={'例如：-y @modelcontextprotocol/server-filesystem /tmp'}
                  value={newCapabilityArgs}
                />
                {argsError ? <span className="field-error">{argsError}</span> : null}
              </Field>
            </div>
          ) : null}
          <button disabled={formDisabled} type="submit">
            {actionPending === 'create-capability' ? '正在注册…' : '注册 Capability'}
          </button>
        </form>
      ) : (
        <EmptyState description="只有 Owner 和 Admin 可以注册 Capability 或发现 MCP 工具。" title="只读权限" />
      )}

      {capabilities.length === 0 ? (
        <EmptyState description="注册 Skill 或 MCP 后，Agent Profile 可以直接绑定复用。" title="还没有 Capability" />
      ) : (
        <ul className="capability-list">
          {capabilities.map((capability) => {
            const tools = capability.config?.mcp?.discoveredTools ?? [];
            return (
              <li className="capability-list-item" key={capability.id}>
                <div className="capability-list-main">
                  <strong>{capability.name}</strong>
                  <span>{capability.kind.toUpperCase()} · {capability.description}</span>
                  {capability.kind === 'mcp' ? <code>{describeMcpConfig(capability)}</code> : null}
                  {tools.length > 0 ? (
                    <ul className="mcp-tool-list">
                      {tools.map((tool) => (
                        <li key={tool.name}>
                          <strong>{tool.name}</strong>
                          {tool.description ? <span>{tool.description}</span> : null}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
                {capability.kind === 'mcp' && canManageCapabilities ? (
                  <button
                    disabled={actionPending === `discover-mcp-${capability.id}`}
                    onClick={() => onDiscoverMcpTools(capability.id)}
                    type="button"
                  >
                    {actionPending === `discover-mcp-${capability.id}` ? '发现中…' : '发现工具'}
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </SectionCard>
  );
}

export { parseArgs };
