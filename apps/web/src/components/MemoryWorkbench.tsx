import { useEffect, useState } from 'react';
import { BookOpen, Check, Plus, Search, X } from 'lucide-react';
import type { MemoryItem, Project, Topic } from '@agent-relay/core';
import { EmptyState } from './Primitives';
import { formatTime } from '../lib/ui';
import { MemoryEditor, type MemoryDraft } from './MemoryEditor';

interface MemoryWorkbenchProps {
  actionPending: string | null;
  canReview: boolean;
  canCreate: boolean;
  users: Map<string, { name: string }>;
  currentProjectId: string;
  initialDraft?: MemoryDraft;
  onDraftConsumed: () => void;
  memories: MemoryItem[];
  projects: Project[];
  topics: Topic[];
  onReview: (memoryId: string, approve: boolean) => void;
  onSave: (input: {
    content: string;
    tags: string[];
    title: string;
    visibility: 'workspace' | 'project';
  }) => Promise<boolean>;
}

const statusLabels: Record<string, string> = {
  draft: '待审核',
  published: '已发布',
  rejected: '已拒绝',
};

export function MemoryWorkbench({
  actionPending,
  canReview,
  canCreate,
  users,
  currentProjectId,
  initialDraft,
  onDraftConsumed,
  memories,
  projects,
  topics,
  onReview,
  onSave,
}: MemoryWorkbenchProps) {
  const [editor, setEditor] = useState<MemoryDraft>();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [scope, setScope] = useState('all');
  useEffect(() => {
    if (initialDraft && canCreate) { setEditor(initialDraft); onDraftConsumed(); }
  }, [initialDraft, canCreate, onDraftConsumed]);
  const topicById = new Map(topics.map((topic) => [topic.id, topic]));
  const projectById = new Map(projects.map((project) => [project.id, project]));

  const filtered = memories.filter((memory) => (status === 'all' || memory.status === status)
    && (scope === 'all' || (scope === 'workspace' ? memory.visibility === 'workspace' : memory.visibility === 'project' && memory.projectId === currentProjectId))
    && [memory.title, memory.content, ...memory.tags].join(' ').toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));

  const describeSource = (memory: MemoryItem) => {
    const topic = memory.topicId ? topicById.get(memory.topicId) : undefined;
    const project = memory.projectId ? projectById.get(memory.projectId) : undefined;
    if (topic && project) return `${project.name} / ${topic.title}`;
    return topic?.title ?? 'Workspace';
  };

  const renderList = (items: MemoryItem[]) => (
    <ul className="memory-list">
      {items.map((memory) => (
        <li key={memory.id} data-memory-id={memory.id}>
          <div className="memory-item-header">
            <strong>{memory.title}</strong>
            <span className={`status-pill status-${memory.status}`}>
              {statusLabels[memory.status] ?? memory.status}
            </span>
          </div>
          <p className="memory-content">{memory.content}</p>
          <div className="memory-meta">
            <span>{describeSource(memory)}</span>
            <span>{memory.visibility === 'project' ? '项目共享' : memory.visibility === 'workspace' ? '团队共享' : '历史私有记录'}</span>
            <span>提交：{users.get(memory.createdBy)?.name ?? '历史成员'}</span>
            <time>{formatTime(memory.createdAt)}</time>
            {memory.reviewedBy ? <span>审核：{users.get(memory.reviewedBy)?.name ?? '历史成员'} · {formatTime(memory.reviewedAt)}</span> : null}
          </div>
          {memory.tags.length > 0 ? <small>{memory.tags.join(' · ')}</small> : null}
          {memory.status === 'draft' && canReview ? (
            <div className="memory-review-actions">
              <button
                disabled={actionPending === `review-memory-${memory.id}`}
                onClick={() => onReview(memory.id, true)}
                type="button"
              >
                <Check size={16} />发布
              </button>
              <button
                disabled={actionPending === `review-memory-${memory.id}`}
                onClick={() => onReview(memory.id, false)}
                type="button"
              >
                <X size={16} />拒绝
              </button>
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );

  return (
    <section className="memory-library" aria-label="团队记忆库">
      <header className="memory-library-header"><div><BookOpen size={20} /><h2>团队记忆</h2><span>{memories.length} 条</span></div>
        {canCreate ? <button className="button-primary" type="button" onClick={() => setEditor({ title: '', content: '', tags: [], visibility: 'workspace' })}><Plus size={16} />新建记忆</button> : <span>只读</span>}</header>
      <div className="memory-toolbar"><label className="memory-search"><Search size={16} /><input type="search" aria-label="搜索团队记忆" placeholder="搜索标题、内容或标签" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <select aria-label="记忆范围" value={scope} onChange={(event) => setScope(event.target.value)}><option value="all">所有范围</option><option value="workspace">团队共享</option><option value="project">当前项目</option></select></div>
      <nav className="memory-filters" aria-label="记忆状态">
        {[['all', '全部'], ['published', '已发布'], ['draft', '待审核'], ['rejected', '已拒绝']].map(([value, label]) => <button type="button" key={value} aria-pressed={status === value} onClick={() => setStatus(value)}>{label}<span>{value === 'all' ? memories.length : memories.filter((memory) => memory.status === value).length}</span></button>)}
      </nav>
      <div className="memory-results">{filtered.length ? renderList(filtered) : <EmptyState title={query ? '没有匹配的记忆' : '暂无记忆'} description={query ? '试试其他关键词或范围。' : '已发布的团队记忆会在这里显示。'} />}</div>
      {editor && canCreate ? <MemoryEditor initial={editor} onSave={onSave} onClose={() => setEditor(undefined)} /> : null}
    </section>
  );
}
