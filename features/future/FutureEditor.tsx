import { useEffect, useId, useRef, useState } from 'react';
import type { ActionItem, DiaryEntry, Principle } from '../../types';
import type { ActionDraftContext, FutureState, Goal, Vision } from '../../types/future';
import { SilkButton } from '../../components/silk/SilkButton';
import { SilkModal } from '../../components/silk/SilkModal';
import { useFutureFormDraft } from './useFutureFormDraft';

export type Editor =
  | { kind: 'vision'; value?: Vision }
  | { kind: 'goal'; value?: Goal; visionId?: string }
  | { kind: 'action'; value?: ActionItem; goalId?: string; scheduledOn?: string; context?: ActionDraftContext };

interface FutureEditorProps {
  actions?: ActionItem[]; entries?: DiaryEntry[]; principles?: Principle[];
  onSelectEntry?: (entry: DiaryEntry) => void; onArchive?: () => void;
  editor: Editor; state: FutureState; opener: HTMLElement | null;
  close: () => void; busy: boolean; notice: string;
  submit: (data: FormData) => Promise<boolean | void> | boolean | void;
  onKindChange?: (kind: 'vision' | 'goal' | 'action') => void;
  onDelete?: () => void;
}

export function FutureEditor({ editor, state, actions: argumentsActions = [], close, busy, notice, submit, onArchive, onDelete }: FutureEditorProps) {
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [dirty, setDirty] = useState(false);
  const draft = useFutureFormDraft(`${editor.kind}:${editor.value?.id ?? 'new'}`, true, formRef);
  useEffect(() => {
    if (!dirty) return;
    const guard = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [dirty]);
  const safeClose = () => {
    if (busy) return;
    if (!dirty || window.confirm('内容尚未保存为正式规划。确定返回吗？')) close();
  };
  const goal = editor.kind === 'goal' ? editor.value : undefined;
  const existingStep = goal ? (argumentsActions.find((action) => action.goalId === goal.id && !action.archivedToPast && (action.status === 'active' || action.status === 'pending'))) : undefined;
  const title = editor.kind === 'goal' ? '方向' : editor.kind === 'action' ? '最小一步' : '愿景';
  return <SilkModal open title={editor.value ? `编辑${title}` : `新建${title}`} onClose={safeClose} className="future-editor-modal">
    <form id={formId} ref={formRef} className="future-editor-form" onChange={() => { setDirty(true); draft.changed(); }} onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      void draft.finish(() => submit(data)).then((saved) => { if (saved) close(); });
    }}>
      {draft.loadFailed && <SilkButton type="button" variant="secondary" onClick={draft.retry}>重新读取草稿</SilkButton>}
      <p role="status" className="future-muted">{draft.message || (!draft.ready ? '正在读取加密草稿…' : '')}</p>
      <fieldset disabled={busy || !draft.ready || draft.saved}>
        {editor.kind === 'goal' && <>
          <label className="future-field">我想推进什么？<textarea name="title" required autoFocus defaultValue={goal?.title} placeholder="写下此刻真正想推进的方向" /></label>
          <label className="future-field">最小的第一步是什么？<input name="firstStep" defaultValue={existingStep?.title ?? ''} placeholder="可以稍后补充" /></label>
          <button type="button" className="future-expand" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>+ 补充衡量标准或背景（可选）</button>
          {expanded && <div className="future-optional">
            {goal?.measurement.kind === 'quantity' && <p className="future-muted">原衡量标准：{goal.measurement.target} {goal.measurement.unit} · 精度 {goal.measurement.precision}。保存时保留原数据。</p>}
            {goal?.tags?.length ? <p className="future-muted">已有标签：{goal.tags.join(' · ')}</p> : null}
            <label className="future-field">所属愿景<select name="visionId" defaultValue={goal?.visionId ?? editor.visionId ?? ''}><option value="">不关联</option>{state.visions.map((vision) => <option key={vision.id} value={vision.id}>{vision.text}</option>)}</select></label>
            <label className="future-field">希望完成的日期<input name="dueDate" type="date" defaultValue={goal?.dueDate ?? ''} /></label>
            {goal && goal.status !== 'completed' && goal.status !== 'ended' && <label className="future-field">方向状态<select name="status" defaultValue={goal.status}><option value="active">进行中</option><option value="paused">酝酿中</option></select></label>}
          </div>}
        </>}
        {editor.kind === 'vision' && <><label className="future-field">我想看见什么？<textarea name="text" required autoFocus defaultValue={editor.value?.text} placeholder="写下一个愿景" /></label>{editor.value && <label className="future-field">状态<select name="status" defaultValue={editor.value.status}><option value="active">进行中</option><option value="paused">酝酿中</option><option value="archived">已归档</option></select></label>}</>}
        {editor.kind === 'action' && <>
          <input type="hidden" name="principleId" defaultValue={editor.context?.principleId ?? editor.value?.principleId ?? ''} />
          <input type="hidden" name="sourceEntryId" defaultValue={editor.context?.sourceEntryId ?? editor.value?.sourceEntryId ?? ''} />
          <input type="hidden" name="evidenceEntryIds" defaultValue={JSON.stringify(editor.context?.evidenceEntryIds ?? editor.value?.evidenceEntryIds ?? [])} />
          <input type="hidden" name="rationale" defaultValue={editor.context?.rationale ?? editor.value?.rationale ?? ''} />
          <label className="future-field">最小的第一步是什么？<textarea name="title" required autoFocus defaultValue={editor.value?.title} placeholder="写一个今天能开始的小动作" /></label>
          <button type="button" className="future-expand" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>+ 补充日期或关联（可选）</button>
          {expanded && <div className="future-optional"><label className="future-field">计划日期<input name="scheduledOn" type="date" defaultValue={editor.value?.scheduledOn ?? editor.scheduledOn ?? ''} /></label><label className="future-field">所属方向<select name="goalId" defaultValue={editor.value?.goalId ?? editor.goalId ?? ''}><option value="">不关联</option>{state.goals.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label></div>}
          {!expanded && <input name="goalId" type="hidden" value={editor.value?.goalId ?? editor.goalId ?? ''} readOnly />}
        </>}
        {notice && <p role="alert">{notice}</p>}
        <div className="future-dialog-actions"><SilkButton type="button" variant="secondary" onClick={safeClose}>取消</SilkButton><SilkButton type="submit" disabled={busy || !draft.ready}>{busy ? '保存中…' : '确定'}</SilkButton></div>
        {editor.value && <div className="future-editor-management">{onArchive && editor.kind !== 'action' && <SilkButton type="button" variant="ghost" onClick={onArchive}>归档并保留历史</SilkButton>}{onDelete && (confirmDelete ? <div role="alert"><p>永久删除后无法恢复，关联行动和反馈也可能受影响。</p><SilkButton type="button" variant="secondary" onClick={() => setConfirmDelete(false)}>取消</SilkButton><SilkButton type="button" variant="danger" onClick={onDelete}>确认删除</SilkButton></div> : <SilkButton type="button" variant="ghost" onClick={() => setConfirmDelete(true)}>删除{title}</SilkButton>)}</div>}
      </fieldset>
    </form>
  </SilkModal>;
}
