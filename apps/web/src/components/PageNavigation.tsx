import type { WorkspacePage } from '../lib/useWorkspacePage';

interface Props { page: WorkspacePage; section: 'resources' | 'members' }
const items: Record<Props['section'], Array<[WorkspacePage, string]>> = {
  resources: [['resources/agents', 'Agent 配置'], ['resources/projects', '项目管理'], ['resources/capabilities', '能力管理'], ['resources/tools', '工具调用']],
  members: [['members/people', '成员名册'], ['members/invites', '邀请管理'], ['members/audit', '审计记录']],
};

export function PageNavigation({ page, section }: Props) {
  return <nav className="page-navigation" aria-label={section === 'resources' ? '资源页面' : '团队管理页面'}>
    {items[section].map(([target, title]) => <a key={target} href={`#/${target}`} aria-current={page === target ? 'page' : undefined}>{title}</a>)}
  </nav>;
}
