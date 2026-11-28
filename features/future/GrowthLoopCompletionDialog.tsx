import { useState } from 'react';
import type { Goal } from '../../types/future';
import { SilkButton } from '../../components/silk/SilkButton';
import { SilkModal } from '../../components/silk/SilkModal';

/** A voluntary milestone, shown only when a direction reaches a terminal state. */
export function GrowthLoopCompletionDialog({ goal, decision, onClose, onConfirm }: {
  goal: Goal;
  decision: 'complete' | 'end';
  onClose: () => void;
  onConfirm: (decision: 'complete' | 'end', note: string) => Promise<void>;
}) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  return <SilkModal open title={decision === 'complete' ? '完成目标' : '归档方向'} onClose={onClose}>
    <p>{goal.title}</p>
    <label className="future-field">这次推进带给你最大的一个发现是什么？（可选）
      <textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="写一句就好，也可以留空" />
    </label>
    <div className="future-dialog-actions"><SilkButton variant="secondary" onClick={onClose} disabled={busy}>取消</SilkButton><SilkButton disabled={busy} onClick={() => { setBusy(true); void onConfirm(decision, note.trim()).finally(() => setBusy(false)); }}>确认{decision === 'complete' ? '完成' : '归档'}</SilkButton></div>
  </SilkModal>;
}
