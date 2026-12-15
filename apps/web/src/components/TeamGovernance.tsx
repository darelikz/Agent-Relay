import { useEffect, useState } from 'react';
import type { AuditRecord } from '@agent-relay/core';
import { fetchJSON, postJSON } from '../api';
import { describeError, formatTime } from '../lib/ui';
import { SectionCard } from './Primitives';

interface InviteSummary { id: string; role: string; status: string; expiresAt: string }
const labels: Record<string, string> = { pending: '待使用', revoked: '已撤销', used: '已使用', expired: '已过期' };

export function TeamGovernance({ workspaceId, revision, view }: { workspaceId: string; revision: unknown; view: 'invites' | 'audit' }) {
  const [invites, setInvites] = useState<InviteSummary[]>([]);
  const [audit, setAudit] = useState<AuditRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let active = true;
    setPending(true);
    Promise.all([
      fetchJSON<InviteSummary[]>(`/api/workspace/invites?workspaceId=${encodeURIComponent(workspaceId)}`),
      fetchJSON<{ records: AuditRecord[]; total: number }>(`/api/audit?workspaceId=${encodeURIComponent(workspaceId)}&offset=${offset}`),
    ]).then(([next, logs]) => {
      if (active) { setInvites(next); setAudit(logs.records); setTotal(logs.total); setError(''); }
    }).catch((reason) => { if (active) setError(describeError(reason, '管理记录加载失败。')); })
      .finally(() => { if (active) setPending(false); });
    return () => { active = false; };
  }, [workspaceId, revision, offset, reload]);
  const revoke = async (inviteId: string) => {
    setPending(true);
    try { await postJSON('/api/workspace/invites/revoke', { workspaceId, inviteId }); setReload((value) => value + 1); }
    catch (reason) { setError(describeError(reason, '撤销邀请失败。')); }
    finally { setPending(false); }
  };
  return <>
    {error ? <div className="error-banner" role="alert">{error}<button onClick={() => setReload((value) => value + 1)}>重试</button></div> : null}
    {view === 'invites' ? <SectionCard title="邀请记录">
      {pending ? <p role="status">正在加载…</p> : null}
      <ul className="member-list">{invites.map((invite) => <li key={invite.id}>
        <span>{invite.role} · {labels[invite.status]} · {formatTime(invite.expiresAt)}</span>
        {invite.status === 'pending' ? <button disabled={pending} onClick={() => void revoke(invite.id)}>撤销邀请</button> : null}
      </li>)}</ul>
      {!invites.length && !pending ? <p>暂无邀请记录</p> : null}
    </SectionCard> : null}
    {view === 'audit' ? <SectionCard title="审计记录">
      <ul className="member-list">{audit.map((record) => <li key={record.id}>
        <span>{record.action} · {record.actorUserId} · {record.targetId} · {formatTime(record.createdAt)}</span>
      </li>)}</ul>
      {!audit.length && !pending ? <p>暂无审计记录</p> : null}
      <button disabled={pending || offset === 0} onClick={() => setOffset(Math.max(0, offset - 50))}>上一页</button>
      <button disabled={pending || offset + 50 >= total} onClick={() => setOffset(offset + 50)}>下一页</button>
    </SectionCard> : null}
  </>;
}
