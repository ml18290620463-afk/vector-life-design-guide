import { ArrowRight } from 'lucide-react';
import type { ProgressNote } from '../../types/futureDirection';
import { futureCopy } from './futureCopy';

export function FutureNoteFields({
  note,
  language,
  reflect,
}: {
  note: ProgressNote;
  language: 'zh' | 'en';
  reflect: boolean;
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
      {reflect && (
        <button className="future-note-reflect-action" type="submit" name="intent" value="reflect">
          {zh ? '保存并沉淀至过去' : 'Save and reflect in Past'}
          <ArrowRight size={17} aria-hidden="true" />
        </button>
      )}
    </>
  );
}
