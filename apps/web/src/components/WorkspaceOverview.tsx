import { ContentHeader } from './ContentHeader';
import { SectionCard } from './Primitives';

interface WorkspaceOverviewProps {
  agentCount: number;
  canManageWorkspace: boolean;
  memberCount: number;
  memoryCount: number;
  onOpenMembers: () => void;
  onOpenResources: () => void;
  onOpenWorkbench: () => void;
  projectCount: number;
  topicCount: number;
  workspaceName: string;
}

export function WorkspaceOverview({
  agentCount,
  canManageWorkspace,
  memberCount,
  memoryCount,
  onOpenMembers,
  onOpenResources,
  onOpenWorkbench,
  projectCount,
  topicCount,
  workspaceName,
}: WorkspaceOverviewProps) {
  return (
    <>
      <ContentHeader
        description="先创建或选择 Agent，再创建 Topic 执行任务。Project 用于归类，Capability 可以稍后绑定。"
        title={`${workspaceName} 总览`}
      />

      <div className="overview-stats">
        <div className="overview-stat">
          <span>Agent Profile</span>
          <strong>{agentCount}</strong>
        </div>
        <div className="overview-stat">
          <span>成员</span>
          <strong>{memberCount}</strong>
        </div>
        <div className="overview-stat">
          <span>Project</span>
          <strong>{projectCount}</strong>
        </div>
        <div className="overview-stat">
          <span>Topic</span>
          <strong>{topicCount}</strong>
        </div>
        <div className="overview-stat">
          <span>Team Memory</span>
          <strong>{memoryCount}</strong>
        </div>
      </div>

      <div className="two-column-cards">
        <SectionCard
          description="Agent 是可复用的执行配置：名称、职责、模型、Prompt 和记忆范围。创建后即可用于 Topic。"
          title="创建 Agent"
        >
          <button className="button-primary" onClick={onOpenResources} type="button">
            创建 Agent Profile
          </button>
        </SectionCard>

        <SectionCard
          description="Topic 是任务现场。Operator 启动 Agent，成员观察过程，Handoff 后接力执行。"
          title="进入任务"
        >
          <button onClick={onOpenWorkbench} type="button">
            打开工作台
          </button>
        </SectionCard>

        <SectionCard
          description={
            canManageWorkspace
              ? 'Owner / Admin 可以管理成员、角色和邀请。'
              : '当前角色只读成员列表，不能调整角色或移除成员。'
          }
          title="成员与权限"
        >
          <button
            className={canManageWorkspace ? '' : 'button-primary'}
            onClick={onOpenMembers}
            type="button"
          >
            {canManageWorkspace ? '管理成员' : '查看成员'}
          </button>
        </SectionCard>

        <SectionCard
          description="产品使用顺序是 Agent 优先；领域模型中 Agent 和 Project 都属于 Workspace。"
          title="值守与交接"
        >
          <ol className="hierarchy-list">
            <li>当前 Operator 执行任务，团队成员查看过程。</li>
            <li>Run 结束后发起交接，由目标成员接受。</li>
            <li>下一位成员保留任务历史，选择 Runtime 继续执行。</li>
            <li>经过审核的经验可用于后续任务。</li>
          </ol>
        </SectionCard>
      </div>
    </>
  );
}
