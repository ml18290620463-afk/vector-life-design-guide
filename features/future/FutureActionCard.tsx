import { useRef, useState } from 'react';
import type { ActionItem } from '../../types';
import { SilkButton } from '../../components/silk/SilkButton';

export function FutureActionCard({ action, busy, onProgress, onNote, onResistance, onEdit }: {
  action: ActionItem;
  busy: boolean;
  onProgress: () => Promise<string | null>;
  onNote: (id: string, note: string) => Promise<void>;
  onResistance: (reason: string) => void;
  onEdit: () => void;
}) {
  const [mode, setMode] = useState<'none' | 'note' | 'resistance'>('none');
  const [note, setNote] = useState('');
  const pendingRecordId = useRef<string | null>(null);
  const commitNote = () => {
    const id = pendingRecordId.current;
    pendingRecordId.current = null;
    if (note.trim() && id) void onNote(id, note.trim());
    setNote('');
    setMode('none');
  };
  return <div className="future-action-card">
    <div className="future-action-card__line"><span>{action.title}</span><SilkButton variant="ghost" onClick={onEdit}>编辑这一步</SilkButton></div>
    <div className="future-action-card__buttons">
      <SilkButton variant="secondary" disabled={busy} onClick={() => { void onProgress().then((id) => { if (id) { pendingRecordId.current = id; setMode('note'); } }); }}>推进了一步</SilkButton>
      <SilkButton variant="ghost" disabled={busy} onClick={() => setMode(mode === 'resistance' ? 'none' : 'resistance')}>遇到阻力</SilkButton>
    </div>
    {mode === 'note' && <input aria-label="体感" value={note} placeholder="顺手记一句体感？回车保存，不写也算完成" onChange={(event) => setNote(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') commitNote(); }} onBlur={commitNote} />}
    {mode === 'resistance' && <div className="future-action-card__reasons">{['太累了', '步骤太大', '方向变了'].map((reason) => <SilkButton key={reason} variant="secondary" disabled={busy} onClick={() => { onResistance(reason); setMode('none'); }}>{reason}</SilkButton>)}<SilkButton variant="ghost" onClick={onEdit}>把这一步拆小</SilkButton></div>}
  </div>;
}
