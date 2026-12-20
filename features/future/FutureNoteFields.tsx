import type { ProgressNote } from '../../types/futureDirection';
import { futureCopy } from './futureCopy';

export function FutureNoteFields({
  note,
  language,
}: {
  note: ProgressNote;
  language: 'zh' | 'en';
}) {
  const c = futureCopy[language];
  const zh = language === 'zh';
  const effective = zh ? '有效经验' : 'What worked';
  const label = note.effective ? effective : c[note.kind];
  return (
    <>
      <textarea aria-label={c.record} required rows={4} name="text" defaultValue={note.content} />
      <label className="future-note-type">
        {zh ? '记录类型' : 'Note type'}
        <select name="noteTag" defaultValue="">
          <option value="">
            {zh ? '自动' : 'Auto'} · {label}
          </option>
          <option value="advance">{c.advance}</option>
          <option value="obstacle">{c.obstacle}</option>
          <option value="effective">{effective}</option>
        </select>
      </label>
    </>
  );
}
