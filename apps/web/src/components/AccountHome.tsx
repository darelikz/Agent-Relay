import logo from '../../../../logo.svg';
import type { PublicUser } from '../types';
import { EmptyState, Field, SectionCard, roleLabels } from './Primitives';

interface AccountHomeProps {
  actionPending: string | null;
  error: string | null;
  newWorkspaceName: string;
  notice: string | null;
  onCreateWorkspace: () => void;
  onEnterWorkspace: (workspaceId: string) => void;
  onLogout: () => void;
  onNewWorkspaceNameChange: (value: string) => void;
  user: PublicUser;
  workspaces: Array<{ id: string; name: string; role: string }>;
}

export function AccountHome({
  actionPending,
  error,
  newWorkspaceName,
  notice,
  onCreateWorkspace,
  onEnterWorkspace,
  onLogout,
  onNewWorkspaceNameChange,
  user,
  workspaces,
}: AccountHomeProps) {
  return (
    <main className="account-shell">
      <header className="account-header">
        <div className="brand-row">
          <img alt="Agent Relay Logo" src={logo} />
          <div>
            <strong>Agent Relay</strong>
            <span>账号首页</span>
          </div>
        </div>

        <div className="account-identity">
          <div>
            <span>当前账号</span>
            <strong>{user.name}</strong>
            <small>{user.email}</small>
          </div>
          <button onClick={onLogout} type="button">
            退出登录
          </button>
        </div>
      </header>

      {error ? <div className="error-banner">{error}</div> : null}
      {notice ? <div className="notice-banner">{notice}</div> : null}

      <div className="account-grid">
        <SectionCard
          description="Workspace 是团队和数据边界。Project、Agent Profile、Team Memory 都在进入 Workspace 后使用。"
          title="我的 Workspace"
        >
          {workspaces.length === 0 ? (
            <EmptyState
              description="你还不在任何 Workspace。可以创建一个 Workspace，或请管理员发送邀请链接。"
              title="还没有 Workspace"
            />
          ) : (
            <ul className="workspace-list">
              {workspaces.map((workspace) => (
                <li key={workspace.id}>
                  <div>
                    <strong>{workspace.name}</strong>
                    <span>{roleLabels[workspace.role] ?? workspace.role}</span>
                  </div>
                  <button
                    className="button-primary"
                    onClick={() => onEnterWorkspace(workspace.id)}
                    type="button"
                  >
                    进入 Workspace
                  </button>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard
          description="创建后你会成为这个 Workspace 的 Owner，可以邀请成员并配置角色。"
          title="创建 Workspace"
        >
          <form
            className="resource-form"
            onSubmit={(event) => {
              event.preventDefault();
              onCreateWorkspace();
            }}
          >
            <Field hint="建议使用团队或客户名称，例如：客户 A 交付团队。" label="Workspace 名称">
              <input
                onChange={(event) => onNewWorkspaceNameChange(event.target.value)}
                placeholder="客户 A 交付团队"
                value={newWorkspaceName}
              />
            </Field>
            <button
              className="button-primary"
              disabled={actionPending === 'create-workspace' || !newWorkspaceName.trim()}
              type="submit"
            >
              创建 Workspace
            </button>
          </form>
        </SectionCard>
      </div>

      <p className="account-role-note">
        Agent Relay 当前没有平台级管理员账号。Owner / Admin 是每个 Workspace 内的管理角色；进入对应
        Workspace 后才能管理成员、Project、Agent 和 Team Memory。
      </p>
    </main>
  );
}
