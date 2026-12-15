import { useRef, useState, useEffect } from 'react';
import { BookmarkPlus, Copy, Send, Square } from 'lucide-react';
import Markdown from 'react-markdown';
import type { ConversationMessage, ConversationRequest, Topic } from '@agent-relay/core';
import { postJSON } from '../api';
import { describeError, formatTime, runtimeOptions } from '../lib/ui';

interface Props {
  topic: Topic;
  workspaceId: string;
  userId: string;
  canSend: boolean;
  canManage: boolean;
  messages: ConversationMessage[];
  requests: ConversationRequest[];
  users: Map<string, { name: string }>;
  agentName: string;
  runtimes: Array<{ name: string; available: boolean; version: string }>;
  onRefresh: () => Promise<void>;
  onProposeMemory: (content: string) => void;
}

const labels: Record<string, string> = { queued: '排队中', running: '正在回复', succeeded: '已完成',
  failed: '失败', cancelled: '已撤回', stopped: '已停止' };

export function SharedConversation({ topic, workspaceId, userId, canSend, canManage, messages, requests,
  users, agentName, runtimes, onRefresh, onProposeMemory }: Props) {
  const [draft, setDraft] = useState('');
  const [runtime, setRuntime] = useState<string>(requests.at(-1)?.runtime ?? 'codex');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');
  const sending = useRef(false);
  const retry = useRef<{ id: string; content: string; runtime: string }>();
  const messageList = useRef<HTMLDivElement>(null);
  const followingLatest = useRef(true);
  const active = requests.find((item) => item.status === 'running');
  const queued = requests.filter((item) => item.status === 'queued');
  const byRequest = new Map(requests.map((item) => [item.id, item]));
  const lastMessage = messages.at(-1);
  useEffect(() => {
    const list = messageList.current;
    if (list && followingLatest.current) list.scrollTop = list.scrollHeight;
  }, [lastMessage?.id, lastMessage?.content]);

  const send = async () => {
    if (sending.current || !draft.trim()) return;
    sending.current = true;
    setPending(true);
    setError('');
    const attempt = retry.current ?? { id: crypto.randomUUID(), content: draft, runtime };
    retry.current = attempt;
    try {
      await postJSON('/api/conversation/send', { workspaceId, topicId: topic.id,
        clientId: attempt.id, content: attempt.content, runtime: attempt.runtime });
      retry.current = undefined;
      setDraft('');
      await onRefresh();
    } catch (reason) { setError(describeError(reason, '消息未确认发送。保留输入，重试不会重复提交。')); }
    finally { sending.current = false; setPending(false); }
  };

  const act = async (action: 'stop' | 'cancel' | 'resume', requestId?: string) => {
    setPending(true);
    setError('');
    try {
      await postJSON(`/api/conversation/${action}`, { workspaceId, topicId: topic.id, requestId });
      await onRefresh();
    } catch (reason) { setError(describeError(reason, '操作失败，请重试。')); }
    finally { setPending(false); }
  };

  return <section className="shared-conversation" aria-label="共享对话">
    <header className="conversation-header">
      <div><h2>{topic.title}</h2><span>{agentName}</span></div>
      <span className="conversation-state">{topic.conversationPaused ? '队列已暂停' : active
        ? `正在处理 ${users.get(active.userId)?.name ?? active.userId} 的消息` : '空闲'}{queued.length ? ` · ${queued.length} 条排队` : ''}</span>
    </header>
    <div className="conversation-messages" ref={messageList} role="log" aria-label="对话消息" tabIndex={0}
      onScroll={(event) => {
        const list = event.currentTarget;
        followingLatest.current = list.scrollHeight - list.scrollTop - list.clientHeight < 80;
      }}>
      {messages.length === 0 ? <div className="conversation-empty">还没有消息</div> : null}
      {messages.map((message) => {
        const request = byRequest.get(message.requestId);
        if (message.role === 'assistant' && !message.content && request?.status === 'queued') return null;
        return <article className={`conversation-message message-${message.role}`} key={message.id} data-message-role={message.role}>
          <header><strong>{message.role === 'assistant' ? agentName : users.get(message.userId ?? '')?.name ?? '历史成员'}</strong>
            <time>{formatTime(message.createdAt)}</time>{request ? <span>{labels[request.status]}</span> : null}</header>
          <div className={`conversation-text${message.role === 'assistant' ? ' markdown-body' : ''}`}>
            {message.role === 'assistant' && message.content ? <Markdown skipHtml>{message.content}</Markdown>
              : message.content || (request?.status === 'running' ? '等待 CLI 输出…' : '无回复正文')}</div>
          {message.role === 'assistant' && request?.error ? <p className="field-error">{request.error}</p> : null}
          {message.role === 'assistant' && request?.contextTruncated ? <small>本轮历史上下文已按长度上限截断</small> : null}
          {message.role === 'assistant' && message.content && request?.status !== 'running' ? <div className="message-tools">
            <button type="button" className="icon-button" title={copied === message.id ? '已复制' : '复制回复'} aria-label={copied === message.id ? '已复制' : '复制回复'}
              onClick={() => { void navigator.clipboard.writeText(message.content).then(() => setCopied(message.id)).catch(() => setError('复制失败，请重试。')); }}><Copy size={16} /></button>
            {canSend ? <button type="button" className="icon-button" title="整理为记忆" aria-label="整理为记忆" onClick={() => onProposeMemory(message.content)}><BookmarkPlus size={16} /></button> : null}
          </div> : null}
          {message.role === 'user' && request?.status === 'queued' && request.userId === userId ?
            <button type="button" disabled={pending} onClick={() => void act('cancel', request.id)}>撤回排队消息</button> : null}
        </article>;
      })}
    </div>
    {error ? <p role="alert" className="error-banner">{error}</p> : null}
    {topic.conversationPaused && canSend ? <div className="conversation-paused"><span>已暂停自动执行，排队消息仍保留。</span>
      <button type="button" disabled={pending} onClick={() => void act('resume')}>继续执行队列</button></div> : null}
    {canSend ? <form className="conversation-composer" onSubmit={(event) => { event.preventDefault(); void send(); }}>
      <textarea aria-label="对话消息" maxLength={20000} placeholder="发送消息" value={draft} disabled={pending}
        onChange={(event) => { setDraft(event.target.value); retry.current = undefined; }} />
      <div className="conversation-controls"><label>Runtime<select aria-label="对话 Runtime" value={runtime} disabled={pending}
        onChange={(event) => { setRuntime(event.target.value); retry.current = undefined; }}>
        {runtimeOptions.map((item) => <option key={item.value} value={item.value} disabled={runtimes.find((value) => value.name === item.value)?.available === false}>
          {item.label}{runtimes.find((value) => value.name === item.value)?.available === false ? '（不可用）' : ''}</option>)}
      </select></label>
      <div>{active && (active.userId === userId || canManage) ? <button type="button" disabled={pending} onClick={() => void act('stop', active.id)}><Square size={14} />停止回复</button> : null}
        <button type="submit" className="button-primary" disabled={pending || !draft.trim() || runtimes.find((value) => value.name === runtime)?.available !== true}>
          <Send size={16} />{pending ? '正在发送…' : '发送消息'}</button></div></div>
      <small>{runtimes.find((value) => value.name === runtime)?.version ?? '正在检查 CLI…'}</small>
    </form> : <p className="conversation-readonly">Viewer 只读</p>}
  </section>;
}
