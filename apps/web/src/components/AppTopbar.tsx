import type { ReactNode } from 'react';
import { roleLabels } from './Primitives';
import { PaneNav } from './PaneNav';
import type { Pane } from '../lib/ui';

interface AppTopbarProps {
  activePane: Pane;
  onPaneChange: (pane: Pane) => void;
  role: string | undefined;
  streamConnected: boolean;
  userEmail: string;
  userName: string;
  workspaceName: string | undefined;
  children?: ReactNode;
}

export function AppTopbar({
  activePane,
  children,
  onPaneChange,
  role,
  streamConnected,
  userEmail,
  userName,
  workspaceName,
}: AppTopbarProps) {
  return (
    <header className="app-topbar">
      <div className="workspace-context">
        <strong>{workspaceName ?? '未选择 Workspace'}</strong>
        <span>
          {userName} · {userEmail} · {roleLabels[role ?? 'member'] ?? 'Member'}
        </span>
      </div>
      <PaneNav activePane={activePane} onChange={onPaneChange} />
      {children}
      <span className={streamConnected ? 'live-status online' : 'live-status offline'}>
        {streamConnected ? '实时连接已开启' : '实时连接重连中'}
      </span>
    </header>
  );
}
