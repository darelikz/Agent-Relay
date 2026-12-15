import type { Pane } from '../lib/ui';

interface PaneNavProps {
  activePane: Pane;
  onChange: (pane: Pane) => void;
}

export function PaneNav({ activePane, onChange }: PaneNavProps) {
  return (
    <nav aria-label="功能导航" className="pane-nav">
      <button
        aria-selected={activePane === 'overview'}
        className={activePane === 'overview' ? 'selected' : ''}
        onClick={() => onChange('overview')}
        role="tab"
        type="button"
      >
        总览
      </button>
      <button
        aria-selected={activePane === 'workbench'}
        className={activePane === 'workbench' ? 'selected' : ''}
        onClick={() => onChange('workbench')}
        role="tab"
        type="button"
      >
        工作台
      </button>
      <button
        aria-selected={activePane === 'resources'}
        className={activePane === 'resources' ? 'selected' : ''}
        onClick={() => onChange('resources')}
        role="tab"
        type="button"
      >
        资源管理
      </button>
      <button
        aria-selected={activePane === 'members'}
        className={activePane === 'members' ? 'selected' : ''}
        onClick={() => onChange('members')}
        role="tab"
        type="button"
      >
        成员与权限
      </button>
    </nav>
  );
}
