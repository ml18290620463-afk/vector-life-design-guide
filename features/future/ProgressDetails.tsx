import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowUp, ChevronRight, MoreHorizontal } from 'lucide-react';
import type { Direction, Progress, ProgressNote } from '../../types/futureDirection';

import { FutureModal, futureScrollContainer } from './FutureNavigation';
import { VisibilityButton } from './FutureVisibility';
import { eventDate } from './futureEventCopy';
import { futureCopy } from './futureCopy';

export function ProgressDetails({
  item,
  directions,
  language,
  busy,
  text,
  setText,
  showDirection,
  notice,
  draftError,
  retryDraft,
  editNote,
  visibility,
  onReflectNote,
  send,
}: {
  item: Progress;
  directions: Direction[];
  language: 'zh' | 'en';
  busy: boolean;
  text: string;
  setText: (value: string) => void;
  showDirection: (id: string) => void;
  notice: string;
  draftError: boolean;
  retryDraft: () => void;
  editNote: (note: ProgressNote) => void;
  visibility: () => void;
  onReflectNote?: (item: Progress, note: ProgressNote) => Promise<boolean>;
  send: (text: string) => Promise<boolean>;
}) {
  const done = item.endedAt !== undefined;
  const c = futureCopy[language];
  const [selection, setSelection] = useState<{ item: Progress; note: ProgressNote }>();
  const stale = selection && selection.item.updatedAt !== item.updatedAt;
  const closeNoteMenu = () => {
    if (!busy) setSelection(undefined);
  };
  const actionsLabel = language === 'zh' ? '进展操作' : 'Update actions';
  const input = useRef<HTMLTextAreaElement>(null);
  const trail = useRef<HTMLOListElement>(null);
  const revealUpdate = useRef(false);
  const composing = useRef(false);
  useLayoutEffect(() => {
    const field = input.current;
    if (!field || globalThis.CSS?.supports?.('field-sizing', 'content')) return;
    // Keep multiline drafts visible in browsers without field-sizing.
    field.style.height = 'auto';
    field.style.height = field.scrollHeight + 'px';
  }, [text, done]);
  useLayoutEffect(() => {
    if (!revealUpdate.current || text) return;
    revealUpdate.current = false;
    const latest = trail.current?.firstElementChild;
    const composer = input.current?.closest('.future-compose');
    const viewport = futureScrollContainer(trail.current);
    if (!latest || !composer || !viewport) return;
    // Preserve navigation unless a tall heading would obscure the new entry.
    const box = latest.getBoundingClientRect();
    const offset = viewport.scrollTop + box.top - viewport.getBoundingClientRect().top;
    const available = viewport.clientHeight - composer.getBoundingClientRect().height;
    viewport.scrollTop =
      offset + Math.min(box.height, available / 2) <= available ? 0 : Math.max(0, offset - 16);
  }, [text, item.notes]);
  const effectiveLabel = language === 'zh' ? '有效经验' : 'What worked';
  return (
    <section className="future-action-detail">
      <div className="future-focus">
        <h2>{item.title}</h2>
        <div className="future-meta">
          <div className="future-links">
            {item.endedAt !== undefined && (
              <time dateTime={new Date(item.endedAt).toISOString()}>
                {c.ended} · {eventDate({ createdAt: item.endedAt })}
              </time>
            )}
            {directions.map((d) => (
              <button
                key={d.id}
                data-focus={d.id}
                className="future-owner"
                onClick={() => showDirection(d.id)}
              >
                <span>{d.title}</span>
                <ChevronRight size={14} aria-hidden="true" />
              </button>
            ))}
          </div>
          <VisibilityButton target={item} language={language} busy={busy} open={visibility} />
        </div>
      </div>
      <ol ref={trail} className="future-trail" aria-label={c.history}>
        {item.notes.map((note) => (
          <li key={note.id}>
            <div className="future-trail-meta">
              <time dateTime={new Date(note.createdAt).toISOString()}>{eventDate(note)}</time>
              {note.kind === 'obstacle' && (
                <span className="future-note-tag" data-kind="obstacle">
                  {c.obstacle}
                </span>
              )}
              {note.effective && (
                <span className="future-note-tag" data-kind="effective">
                  {effectiveLabel}
                </span>
              )}
              {(!done || onReflectNote) && (
                <button
                  className="future-icon"
                  type="button"
                  aria-label={actionsLabel}
                  aria-describedby={'future-note-' + note.id}
                  aria-haspopup="dialog"
                  disabled={busy}
                  onClick={() => setSelection({ item, note })}
                >
                  <MoreHorizontal size={20} aria-hidden="true" />
                </button>
              )}
            </div>
            <p id={'future-note-' + note.id}>{note.content}</p>
          </li>
        ))}
      </ol>
      {selection && (
        <FutureModal
          open
          title={actionsLabel}
          className="future-editor-modal future-menu"
          onClose={closeNoteMenu}
        >
          <div className="future-options">
            <p className="future-excerpt">{selection.note.content}</p>
            {!done && (
              <button
                disabled={busy || stale}
                onClick={() => {
                  closeNoteMenu();
                  editNote(selection.note);
                }}
              >
                {c.editNote}
              </button>
            )}
            {onReflectNote && (
              <button
                disabled={busy || stale}
                onClick={async () => {
                  if (await onReflectNote(selection.item, selection.note)) setSelection(undefined);
                }}
              >
                {c.reflect}
              </button>
            )}
            {(stale || notice) && <p role="alert">{stale ? c.progressChanged : notice}</p>}
            <button data-cancel disabled={busy} onClick={closeNoteMenu}>
              {c.cancel}
            </button>
          </div>
        </FutureModal>
      )}
      {!done && (
        <div className="future-compose">
          {!selection && notice && <div role="alert">{notice}</div>}
          {draftError && (
            <div role="alert">
              {c.draftFailed} <button onClick={retryDraft}>{c.retry}</button>
            </div>
          )}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!text.trim() || busy || composing.current) return;
              if (await send(text.trim())) {
                revealUpdate.current = true;
                setText('');
                input.current?.focus({ preventScroll: true });
              } else input.current?.focus();
            }}
          >
            <textarea
              ref={input}
              rows={1}
              aria-label={c.record}
              placeholder={c.recordHint}
              value={text}
              readOnly={busy}
              onChange={(e) => setText(e.target.value)}
              onCompositionStart={() => {
                composing.current = true;
              }}
              onCompositionEnd={() => {
                composing.current = false;
              }}
              onKeyDown={(e) => {
                if (
                  e.key === 'Enter' &&
                  !e.shiftKey &&
                  !composing.current &&
                  !e.nativeEvent.isComposing &&
                  e.keyCode !== 229
                ) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
            />
            <button
              className="future-send"
              disabled={busy || !text.trim()}
              aria-label={c.send}
              title={c.send}
            >
              <ArrowUp size={20} aria-hidden="true" />
            </button>
          </form>
        </div>
      )}
    </section>
  );
}

export function ProgressOptions({
  item,
  language,
  busy,
  hasUnsentDraft,
  onRename,
  onLinkDirections,
  onToggleEnded,
  onRemove,
}: {
  item: Progress;
  language: 'zh' | 'en';
  busy: boolean;
  hasUnsentDraft: boolean;
  onRename: () => void;
  onLinkDirections: () => void;
  onToggleEnded: () => void;
  onRemove: () => void;
}) {
  const c = futureCopy[language];
  return (
    <>
      <button disabled={busy} onClick={onRename}>
        {c.rename}
      </button>
      <button disabled={busy} onClick={onLinkDirections}>
        {c.linkDirections}
      </button>
      <button disabled={busy || hasUnsentDraft} onClick={onToggleEnded}>
        {item.endedAt === undefined ? c.endProgress : c.resume}
      </button>
      {hasUnsentDraft && <p className="future-draft-status">{c.unsent}</p>}
      <button className="future-danger" disabled={busy} onClick={onRemove}>
        {c.remove}
      </button>
    </>
  );
}
