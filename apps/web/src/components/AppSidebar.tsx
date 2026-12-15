import type { AgentProfile, Project, Topic } from '@agent-relay/core';
import logo from '../../../../logo.svg';
import type { PublicUser } from '../types';
import { Field, roleLabels } from './Primitives';

interface AppSidebarProps {
  actionPending: string | null;
  agents: AgentProfile[];
  canOperate: boolean;
  newTopicTitle: string;
  onCreateTopic: () => void;
  onExitWorkspace: () => void;
  onNewTopicTitleChange: (value: string) => void;
  onLogout: () => void;
  onProjectChange: (value: string) => void;
  onSelectedAgentChange: (value: string) => void;
  onTopicSelect: (value: string) => void;
  projectTopics: Topic[];
  projects: Project[];
  selectedAgentId: string;
  selectedProjectId: string;
  selectedTopicId: string;
  selectedWorkspaceId: string;
  workspaceName: string | undefined;
  workspaceRole: string | undefined;
  userById: Map<string, PublicUser>;
}

export function AppSidebar({
  actionPending,
  agents,
  canOperate,
  newTopicTitle,
  onCreateTopic,
  onExitWorkspace,
  onNewTopicTitleChange,
  onLogout,
  onProjectChange,
  onSelectedAgentChange,
  onTopicSelect,
  projectTopics,
  projects,
  selectedAgentId,
  selectedProjectId,
  selectedTopicId,
  selectedWorkspaceId,
  workspaceName,
  workspaceRole,
  userById,
}: AppSidebarProps) {
  return (
    <aside className="app-sidebar" id="conversation-navigation">
      <div className="brand-row">
        <img alt="Agent Relay Logo" src={logo} />
        <div>
          <strong>Agent Relay</strong>
          <span>团队 Agent 工作台</span>
        </div>
      </div>

      <div className="workspace-scope">
        <span>当前 Workspace</span>
        <strong>{workspaceName ?? '--'}</strong>
        <small>{roleLabels[workspaceRole ?? 'member'] ?? 'Member'}</small>
      </div>

      <button className="exit-workspace-button" onClick={onExitWorkspace} type="button">
        返回账号首页
      </button>

      <Field label="Agent">
        <select onChange={(event) => onSelectedAgentChange(event.target.value)} value={selectedAgentId}>
          {agents.map((agent) => (
            <option key={agent.id} value={agent.id}>
              {agent.name}
            </option>
          ))}
        </select>
      </Field>

      <Field label="Project">
        <select onChange={(event) => onProjectChange(event.target.value)} value={selectedProjectId}>
          {projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </select>
      </Field>

      <div className="topic-list">
        <div className="topic-list-header">
          <span>Topic</span>
          <strong>{projectTopics.length}</strong>
        </div>
        {projectTopics.length === 0 ? (
          <p>当前 Project 还没有 Topic。</p>
        ) : (
          projectTopics.map((topic) => (
            <button
              className={topic.id === selectedTopicId ? 'selected' : ''}
              key={topic.id}
              onClick={() => onTopicSelect(topic.id)}
              type="button"
            >
              <span>{topic.title}</span>
              <small>{agents.find((agent) => agent.id === topic.agentProfileId)?.name ?? '--'}</small>
            </button>
          ))
        )}
      </div>

      {canOperate ? (
        <form
          className="topic-create-form"
          onSubmit={(event) => {
            event.preventDefault();
            onCreateTopic();
          }}
        >
          <Field hint="同一 Workspace 的成员共享此对话，Member 可直接发送。" label="Topic 名称">
            <input
              onChange={(event) => onNewTopicTitleChange(event.target.value)}
              placeholder="例如：整理客户交付文档"
              value={newTopicTitle}
            />
          </Field>
          <button
            disabled={
              actionPending === 'create-topic' ||
              !newTopicTitle.trim() ||
              !selectedProjectId ||
              !selectedAgentId
            }
            title="需要选择 Project 和 Agent，并填写 Topic 名称"
            type="submit"
          >
            创建 Topic
          </button>
        </form>
      ) : null}

      <button className="logout-button" onClick={onLogout} type="button">
        退出登录
      </button>
    </aside>
  );
}
