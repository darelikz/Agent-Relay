import { useEffect, useRef, useState } from 'react';
import { X, Send } from 'lucide-react';
import { Field } from './Primitives';

export interface MemoryDraft {
  title: string;
  content: string;
  tags: string[];
  visibility: 'workspace' | 'project';
}

interface Props {
  initial: MemoryDraft;
  onClose: () => void;
  onSave: (input: MemoryDraft) => Promise<boolean>;
}

export function MemoryEditor({ initial, onClose, onSave }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleInput = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState(initial.title);
  const [content, setContent] = useState(initial.content);
  const [tags, setTags] = useState(initial.tags.join(', '));
  const [visibility, setVisibility] = useState(initial.visibility);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const submitting = useRef(false);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    titleInput.current?.focus();
    return () => element?.close();
  }, []);

  const submit = async () => {
    if (submitting.current || !title.trim() || !content.trim()) return;
    submitting.current = true;
    setPending(true);
    setError('');
    try {
      const saved = await onSave({ title: title.trim(), content: content.trim(), visibility,
        tags: [...new Set(tags.split(/[,，\s]+/).map((tag) => tag.trim()).filter(Boolean))].slice(0, 10) });
      if (saved) onClose();
      else setError('提交未成功，输入已保留，请重试。');
    } catch { setError('提交未成功，输入已保留，请重试。'); }
    finally { submitting.current = false; setPending(false); }
  };

  return <dialog ref={dialog} className="memory-editor" aria-labelledby="memory-editor-title"
    onCancel={(event) => { event.preventDefault(); if (!pending) onClose(); }}>
    <header><h2 id="memory-editor-title">新建团队记忆</h2>
      <button type="button" className="icon-button" aria-label="关闭" title="关闭" disabled={pending} onClick={onClose}><X size={18} /></button></header>
    <form onSubmit={(event) => { event.preventDefault(); void submit(); }} aria-busy={pending}>
      <Field label="标题"><input ref={titleInput} aria-label="标题" maxLength={160} required value={title} onChange={(event) => setTitle(event.target.value)} placeholder="例如：客户演示偏好" disabled={pending} /></Field>
      <Field label="内容"><textarea aria-label="内容" maxLength={10000} required value={content} onChange={(event) => setContent(event.target.value)} placeholder="写清楚这条经验以后如何复用。" disabled={pending} /></Field>
      <div className="form-grid"><Field label="标签"><input aria-label="标签" value={tags} onChange={(event) => setTags(event.target.value)} placeholder="交付, 客户偏好" disabled={pending} /></Field>
        <Field label="生效范围"><select aria-label="生效范围" value={visibility} onChange={(event) => setVisibility(event.target.value as MemoryDraft['visibility'])} disabled={pending}>
          <option value="workspace">团队共享</option><option value="project">当前项目</option></select></Field></div>
      {error ? <p className="field-error" role="alert">{error}</p> : null}
      <footer><span>提交后等待管理员审核</span><button type="button" disabled={pending} onClick={onClose}>取消</button>
        <button type="submit" className="button-primary" disabled={pending || !title.trim() || !content.trim()}><Send size={16} />{pending ? '正在提交…' : '提交记忆审核'}</button></footer>
    </form>
  </dialog>;
}
