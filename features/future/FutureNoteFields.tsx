import { ArrowRight } from 'lucide-react';
import type { ProgressNote } from '../../types/futureDirection';
import { futureCopy } from './futureCopy';

export function FutureNoteFields({
  note,
  language,
  reflect,
  edited,
}: {
  note: ProgressNote;
  language: 'zh' | 'en';
  reflect: boolean;
  edited: boolean;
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
        <div>
          <button
            className="future-note-reflect-action"
            type="submit"
            name="intent"
            value="reflect"
          >
            {edited ? (zh ? '保存并沉淀至过去' : 'Save and reflect in Past') : c.reflect}
            <ArrowRight size={17} aria-hidden="true" />
          </button>
          {edited && (
            <p className="future-note-explanation">
              {zh
                ? '先保存这次修改，再带着新内容去反思。'
                : 'Save this change first, then reflect on the updated entry.'}
            </p>
          )}
        </div>
      )}
    </>
  );
}
