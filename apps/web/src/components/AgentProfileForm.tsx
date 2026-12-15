import type { PublicCapability as Capability, AgentProfile } from '@agent-relay/core';
import { CapabilityPicker } from './CapabilityPicker';
import { Field, SectionCard } from './Primitives';
import { agentTemplates } from '@agent-relay/core';

interface AgentProfileFormProps {
  editing?: boolean;
  onCancel?: () => void;
  actionPending: string | null;
  capabilities: Capability[];
  newAgentDescription: string;
  newAgentMemoryPolicy: AgentProfile['memoryPolicy'];
  newAgentMcp: string[];
  newAgentModel: string;
  newAgentName: string;
  newAgentPlugins: string[];
  newAgentPrompt: string;
  newAgentSkills: string[];
  onNewAgentDescriptionChange: (value: string) => void;
  onNewAgentMemoryPolicyChange: (value: AgentProfile['memoryPolicy']) => void;
  onNewAgentMcpChange: (value: string[]) => void;
  onNewAgentModelChange: (value: string) => void;
  onNewAgentNameChange: (value: string) => void;
  onNewAgentPluginsChange: (value: string[]) => void;
  onNewAgentPromptChange: (value: string) => void;
  onNewAgentSkillsChange: (value: string[]) => void;
  onSubmit: () => void;
}

export function AgentProfileForm({
  editing = false,
  onCancel,
  actionPending,
  capabilities,
  newAgentDescription,
  newAgentMemoryPolicy,
  newAgentMcp,
  newAgentModel,
  newAgentName,
  newAgentPlugins,
  newAgentPrompt,
  newAgentSkills,
  onNewAgentDescriptionChange,
  onNewAgentMemoryPolicyChange,
  onNewAgentMcpChange,
  onNewAgentModelChange,
  onNewAgentNameChange,
  onNewAgentPluginsChange,
  onNewAgentPromptChange,
  onNewAgentSkillsChange,
  onSubmit,
}: AgentProfileFormProps) {
  return (
    <SectionCard
      description="Agent 是可复用的执行配置。Skill 和 MCP 可以稍后绑定。"
      title={editing ? '编辑 Agent Profile' : '创建 Agent Profile'}
    >
      <form
        className="agent-form"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        {!editing ? <Field label="Agent 模板">
          <select aria-label="Agent 模板" defaultValue="" onChange={(event) => {
            const template = agentTemplates.find((item) => item.id === event.target.value);
            if (!template) return;
            onNewAgentNameChange(template.name);
            onNewAgentDescriptionChange(template.description);
            onNewAgentPromptChange(template.prompt);
            onNewAgentModelChange('default');
          }}>
            <option value="">自定义 Agent</option>
            {agentTemplates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}
          </select>
        </Field> : null}
        <div className="form-grid">
          <Field label="名称">
            <input
              onChange={(event) => onNewAgentNameChange(event.target.value)}
              placeholder="例如：交付文档助手"
              value={newAgentName}
            />
          </Field>
          <Field label="模型">
            <input
              onChange={(event) => onNewAgentModelChange(event.target.value)}
              placeholder="gpt-5"
              value={newAgentModel}
            />
          </Field>
          <Field label="描述">
            <input
              onChange={(event) => onNewAgentDescriptionChange(event.target.value)}
              placeholder="这个 Agent 负责什么"
              value={newAgentDescription}
            />
          </Field>
          <Field label="记忆范围">
            <select
              onChange={(event) =>
                onNewAgentMemoryPolicyChange(event.target.value as AgentProfile['memoryPolicy'])
              }
              value={newAgentMemoryPolicy}
            >
              <option value="workspace">Workspace</option>
              <option value="project">Project</option>
              <option value="topic">Topic</option>
            </select>
          </Field>
        </div>
        <Field label="Prompt">
          <textarea
            onChange={(event) => onNewAgentPromptChange(event.target.value)}
            placeholder="定义角色、边界和输出格式。"
            value={newAgentPrompt}
          />
        </Field>
        <details className="advanced-config">
          <summary>高级配置：Skill / MCP</summary>
          <div className="capability-picker-grid">
            <CapabilityPicker
              capabilities={capabilities}
              kind="skill"
              onChange={onNewAgentSkillsChange}
              selected={newAgentSkills}
              title="Skill"
            />
            <CapabilityPicker
              capabilities={capabilities}
              kind="mcp"
              onChange={onNewAgentMcpChange}
              selected={newAgentMcp}
              title="MCP"
            />
          </div>
        </details>
        <button
          className="button-primary"
          disabled={
            actionPending === 'create-agent' || !newAgentName.trim() || !newAgentModel.trim()
          }
          type="submit"
        >
          {actionPending === 'create-agent' ? '正在保存…' : editing ? '保存 Agent Profile' : '创建 Agent Profile'}
        </button>
        {editing ? <button type="button" onClick={onCancel}>取消编辑</button> : null}
      </form>
    </SectionCard>
  );
}
