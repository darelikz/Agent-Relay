import { StatusPill } from './Primitives';

interface TopicHeroProps {
  agentName: string | undefined;
  isOperator: boolean;
  latestRunStatus: string | undefined;
  observerNames: string[];
  operatorName: string | undefined;
  projectName: string | undefined;
  runtimeName: string;
  title: string;
  updatedAt?: string;
}

export function TopicHero({
  agentName,
  isOperator,
  latestRunStatus,
  observerNames,
  operatorName,
  projectName,
  runtimeName,
  title,
  updatedAt,
}: TopicHeroProps) {
  return (
    <section className="topic-hero" aria-labelledby="topic-hero-title">
      <div className="topic-hero-main">
        <div className="topic-hero-title-row">
          <h2 id="topic-hero-title">{title}</h2>
          {latestRunStatus ? <StatusPill status={latestRunStatus} /> : <span className="status-pill">未开始</span>}
        </div>
        <p className="topic-hero-context">
          {projectName ?? '--'} · {agentName ?? '--'} · Runtime：{runtimeName}
        </p>
        <div className="topic-hero-meta">
          <div>
            <span>当前角色</span>
            <strong>{isOperator ? 'Operator' : 'Observer'}</strong>
          </div>
          <div>
            <span>Operator</span>
            <strong>{operatorName ?? '--'}</strong>
          </div>
          <div>
            <span>Observer</span>
            <strong>{observerNames.join('、') || '--'}</strong>
          </div>
          <div>
            <span>最近更新</span>
            <strong>{updatedAt ?? '--'}</strong>
          </div>
        </div>
      </div>
    </section>
  );
}
