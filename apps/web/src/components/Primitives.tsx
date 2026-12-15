import type { ReactNode } from 'react';

export const roleLabels: Record<string, string> = {
  owner: 'Owner',
  admin: 'Admin',
  member: 'Member',
  viewer: 'Viewer',
};

export const runStatusLabels: Record<string, string> = {
  queued: '排队中',
  running: '运行中',
  waiting: '等待输入',
  succeeded: '已完成',
  failed: '已失败',
  stopped: '已停止',
};

interface FieldProps {
  children: ReactNode;
  hint?: string;
  label: string;
}

export function Field({ children, hint, label }: FieldProps) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  );
}

interface SectionCardProps {
  action?: ReactNode;
  children: ReactNode;
  description?: string;
  title: string;
}

export function SectionCard({ action, children, description, title }: SectionCardProps) {
  return (
    <section className="section-card">
      <header className="section-card-header">
        <div>
          <h2>{title}</h2>
          {description ? <p>{description}</p> : null}
        </div>
        {action ? <div className="section-card-action">{action}</div> : null}
      </header>
      <div className="section-card-body">{children}</div>
    </section>
  );
}

interface EmptyStateProps {
  action?: ReactNode;
  description: string;
  title: string;
}

export function EmptyState({ action, description, title }: EmptyStateProps) {
  return (
    <div className="empty-state">
      <strong>{title}</strong>
      <span>{description}</span>
      {action ? <div className="empty-state-action">{action}</div> : null}
    </div>
  );
}

interface StatusPillProps {
  status: string;
}

export function StatusPill({ status }: StatusPillProps) {
  const label = runStatusLabels[status] ?? '未知状态';
  return <span className={`status-pill status-${status}`}>{label}</span>;
}
