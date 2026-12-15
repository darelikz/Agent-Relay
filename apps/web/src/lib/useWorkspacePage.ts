import { useCallback, useEffect, useState } from 'react';
import type { Pane } from './ui';

const pages = ['overview', 'workbench', 'resources/agents', 'resources/projects', 'resources/capabilities', 'resources/tools',
  'members/people', 'members/invites', 'members/audit'] as const;
export type WorkspacePage = typeof pages[number];
const readPage = (): WorkspacePage => {
  const value = window.location.hash.replace(/^#\/?/, '');
  return pages.includes(value as WorkspacePage) ? value as WorkspacePage : 'overview';
};
const defaults: Record<Pane, WorkspacePage> = { overview: 'overview', workbench: 'workbench', resources: 'resources/agents', members: 'members/people' };

export function useWorkspacePage() {
  const [page, setPage] = useState<WorkspacePage>(readPage);
  useEffect(() => {
    const onChange = () => setPage(readPage());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  const navigate = useCallback((target: WorkspacePage) => {
    setPage(target);
    if (window.location.hash !== `#/${target}`) window.location.hash = `/${target}`;
  }, []);
  const setPane = useCallback((pane: Pane) => navigate(defaults[pane]), [navigate]);
  return { page, activePane: page.split('/')[0] as Pane, navigate, setPane };
}
