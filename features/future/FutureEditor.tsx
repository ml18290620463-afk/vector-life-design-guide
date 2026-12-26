import { ChevronDown, ChevronLeft, Plus } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { Direction, Progress, ProgressNote } from '../../types/futureDirection';
import type { ActionDraftContext } from '../../types/future';
import { FutureModal } from './FutureNavigation';
import { FutureNoteFields } from './FutureNoteFields';
import { eventDate } from './futureEventCopy';
import { useFutureFormDraft } from './useFutureFormDraft';
import { futureCopy } from './futureCopy';
export type Editor =
  | { kind: 'direction'; direction?: Direction; context?: ActionDraftContext }
  | { kind: 'progress'; item?: Progress; context?: ActionDraftContext }
  | { kind: 'note'; item: Progress; event: ProgressNote };

type Choice = Pick<Direction, 'id' | 'title'> & { endedAt?: number; createdAt?: number };
function NewLink({
  title,
  language,
  focus,
}: {
  title: string;
  language: 'zh' | 'en';
  focus?: boolean;
}) {
  const c = futureCopy[language];
  return (
    <label>
      {title}
      <input
        name="newLink"
        autoFocus={focus}
        placeholder={title === c.newDirection ? c.ask : c.progressPlaceholder}
      />
    </label>
  );
}

export function LinkChoices({
  choices,
  selected = [],
  language,
  create,
}: {
  choices: Choice[];
  selected?: string[];
  language: 'zh' | 'en';
  create?: string;
}) {
  const c = futureCopy[language];
  const counts = new Map<string, number>();
  for (const { title } of choices) counts.set(title, (counts.get(title) ?? 0) + 1);
  return (
    <div className="future-choices">
      {choices.map((item) => (
        <label className="future-choice" key={item.id}>
          <input
            type="checkbox"
            name={'link:' + item.id}
            defaultChecked={selected.includes(item.id)}
          />
          <span>
            {item.title}
            {item.createdAt !== undefined && counts.get(item.title)! > 1 && (
              <small> · {eventDate({ createdAt: item.createdAt })}</small>
            )}
            {item.endedAt !== undefined ? ' · ' + c.ended : ''}
          </span>
        </label>
      ))}
      {create && <NewLink title={create} language={language} />}
    </div>
  );
}

export function linkedIds(data: FormData) {
  return Array.from(data.keys())
    .filter((key) => key.startsWith('link:'))
    .map((key) => key.slice(5));
}

function LinkSelector({
  title,
  ready,
  ...props
}: {
  title: string;
  ready: boolean;
} & Parameters<typeof LinkChoices>[0]) {
  const root = useRef<HTMLDetailsElement>(null);
  const [summary, setSummary] = useState('');
  const sync = () => {
    const el = root.current;
    if (!el) return;
    const selected = Array.from(
      el.querySelectorAll('input:checked'),
      (node) => node.parentElement?.textContent ?? '',
    );
    const created = el.querySelector<HTMLInputElement>('[name=newLink]')?.value.trim();
    if (created) selected.push(created);
    setSummary(selected.length > 1 ? String(selected.length) : (selected[0] ?? ''));
  };
  useEffect(() => {
    if (ready) sync();
  }, [ready]);
  return (
    <details className="future-link-selector" ref={root} onChange={sync}>
      <summary>
        {title}
        <span>{summary}</span>
        <ChevronDown size={16} aria-hidden="true" />
      </summary>
      <LinkChoices {...props} />
    </details>
  );
}

export type LinkTarget =
  | { kind: 'direction'; id: string; revision: number; selected: string[] }
  | { kind: 'progress'; item: Progress };

export function LinkEditor({
  target,
  choices,
  language,
  busy,
  notice,
  close,
  submit,
}: {
  target: LinkTarget;
  choices: Choice[];
  language: 'zh' | 'en';
  busy: boolean;
  notice: string;
  close: () => void;
  submit: (data: FormData) => void;
}) {
  const c = futureCopy[language];
  const direction = target.kind === 'direction';
  const selected = direction ? target.selected : target.item.directionIds;
  const [changed, setChanged] = useState(false);
  const [adding, setAdding] = useState(false);
  const create = direction ? c.newAction : c.newDirection;
  return (
    <FutureModal
      open
      title={direction ? c.linkProgress : c.linkDirections}
      className="future-editor-modal"
      onClose={close}
    >
      <form
        className="future-editor-form"
        onChange={(event) => {
          const data = new FormData(event.currentTarget);
          const ids = linkedIds(data);
          setChanged(
            !!String(data.get('newLink') ?? '').trim() ||
              ids.length !== selected.length ||
              ids.some((id) => !selected.includes(id)),
          );
        }}
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy && changed) submit(new FormData(event.currentTarget));
        }}
      >
        <fieldset className="future-link-fields" disabled={busy}>
          {choices.length > 0 && (
            <LinkChoices choices={choices} selected={selected} language={language} />
          )}
          {choices.length === 0 || adding ? (
            <NewLink title={create} language={language} focus={adding} />
          ) : (
            <button type="button" className="future-link-action" onClick={() => setAdding(true)}>
              <Plus size={16} aria-hidden="true" />
              {create}
            </button>
          )}
        </fieldset>
        {notice && (
          <p tabIndex={-1} role="alert">
            {notice}
          </p>
        )}
        <div className="future-editor-buttons">
          <button type="button" disabled={busy} onClick={close}>
            {c.cancel}
          </button>
          <button className="future-cta" disabled={busy || !changed} type="submit">
            {c.save}
          </button>
        </div>
      </form>
    </FutureModal>
  );
}
export function FutureEditor({
  editor,
  choices = [],
  language,
  busy,
  notice,
  flushComposeDraft,
  submit,
  close,
  cancel,
}: {
  cancel?: () => void;
  editor: Editor;
  choices?: Choice[];
  language: 'zh' | 'en';
  busy: boolean;
  notice: string;
  flushComposeDraft?: () => Promise<unknown>;
  submit: (data: FormData) => Promise<boolean | ProgressNote>;
  close: () => void;
}) {
  const c = futureCopy[language];
  const composing = useRef(false);
  const [leaving, setLeaving] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const discardDescription = useId();
  const discardButton = useRef<HTMLButtonElement>(null);
  const cancelDiscard = useRef<HTMLButtonElement>(null);
  const wasDiscarding = useRef(false);
  useLayoutEffect(() => {
    if (discarding) cancelDiscard.current?.focus();
    else if (wasDiscarding.current) discardButton.current?.focus();
    wasDiscarding.current = discarding;
  }, [discarding]);
  const [submitting, setSubmitting] = useState(false);
  const pending = busy || leaving || submitting;
  const zh = language === 'zh';
  const note = editor.kind === 'note';
  const allowed =
    (editor.kind === 'direction' ? editor.direction : editor.item)?.aiVisibility === 'allowed';
  const form = useRef<HTMLFormElement>(null);
  const key =
    editor.kind === 'direction'
      ? 'direction:' +
        (editor.direction?.id ??
          editor.context?.principleId ??
          editor.context?.sourceEntryId ??
          'new')
      : editor.kind === 'progress'
        ? 'progress:' +
          (editor.item?.id ??
            (editor.context?.principleId ? 'principle:' + editor.context.principleId : 'new'))
        : 'advance:note:' + editor.event.id;
  const draft = useFutureFormDraft(
    'v2:' + key,
    true,
    form,
    language,
    flushComposeDraft,
    editor.kind === 'note' ? undefined : editor.context?.principleId,
  );
  const [hasText, setHasText] = useState(false);
  const syncText = () => {
    const field = form.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>(
      '[name="text"]',
    );
    setHasText(!!field?.value.trim());
  };
  // Restoring a draft writes directly to the DOM without an input event.
  useLayoutEffect(syncText, [draft.ready, key]);
  const saveDisabled = pending || discarding || !draft.ready || !hasText;
  const leave = async (discard = false) => {
    if (pending) return;
    if (!discard && discarding) {
      setDiscarding(false);
      return;
    }
    if (!draft.hasDraft || draft.saved) {
      (cancel ?? close)();
      return;
    }
    setLeaving(true);
    if (await draft.leave(discard)) (cancel ?? close)();
    else {
      setLeaving(false);
      setDiscarding(false);
    }
  };
  const changedNote = (data: FormData) =>
    editor.kind === 'note' &&
    (String(data.get('text') ?? '').trim() !== editor.event.content || !!data.get('noteTag'));
  useEffect(() => {
    if (notice && !pending) form.current?.querySelector<HTMLElement>('[role="alert"]')?.focus();
  }, [notice, pending]);
  // The fieldset starts disabled. Respect any focus the user moved while loading.
  useEffect(() => {
    if (draft.ready && form.current?.closest('[role="dialog"]') === document.activeElement)
      form.current.querySelector<HTMLElement>('[name="text"]')?.focus();
  }, [draft.ready]);
  const title =
    editor.kind === 'direction'
      ? editor.direction
        ? c.edit
        : c.newDirection
      : editor.kind === 'progress'
        ? editor.item
          ? c.rename
          : c.newAction
        : c.editNote;
  return (
    <FutureModal
      open
      title={title}
      onClose={() => void leave()}
      className={'future-editor-modal' + (note ? ' future-note-editor' : '')}
    >
      <form
        ref={form}
        className="future-editor-form"
        onChange={() => {
          syncText();
          draft.changed();
          setDiscarding(false);
        }}
        onCompositionStart={() => {
          composing.current = true;
        }}
        onCompositionEnd={() => {
          composing.current = false;
        }}
        onSubmit={async (e) => {
          e.preventDefault();
          if (composing.current || saveDisabled) return;
          const data = new FormData(e.currentTarget);
          setSubmitting(true);
          const saved = await draft.finish(async () => {
            if (editor.kind === 'note' && !changedNote(data)) return true;
            const result = await submit(data);
            return !!result;
          });
          setSubmitting(false);
          if (!saved) return;
          close();
        }}
      >
        {note && (
          <>
            <div className="future-note-toolbar">
              <button
                type="button"
                onClick={() => void leave()}
                disabled={pending}
                aria-label={c.close}
              >
                <ChevronLeft aria-hidden="true" size={20} />
              </button>
              <button type="submit" className="future-cta" disabled={saveDisabled}>
                {c.save}
              </button>
            </div>
            <div className="future-note-context">
              <h2>{title}</h2>
              <p>
                {editor.item.title} · {eventDate(editor.event)}
              </p>
            </div>
          </>
        )}
        {editor.kind !== 'note' && editor.context?.principleId && (
          <p className="future-source">
            {c.sourcePrinciple} · {editor.context.rationale}
          </p>
        )}
        <fieldset disabled={pending || discarding || !draft.ready || draft.saved}>
          {editor.kind === 'direction' ? (
            <>
              <label>
                {c.title}
                <input
                  required
                  name="text"
                  placeholder={c.ask}
                  defaultValue={editor.direction?.title}
                />
              </label>
              <label>
                {c.intention}
                <textarea
                  rows={2}
                  name="why"
                  defaultValue={
                    editor.direction?.why ??
                    (editor.context?.principleId ? '' : editor.context?.rationale)
                  }
                />
              </label>
              {!editor.direction && choices.length > 0 && (
                <LinkSelector
                  title={c.linkProgress}
                  ready={draft.ready}
                  choices={choices}
                  language={language}
                />
              )}
            </>
          ) : editor.kind === 'progress' ? (
            <>
              <label>
                {c.progressTitle}
                <input
                  name="text"
                  required
                  placeholder={c.progressPlaceholder}
                  defaultValue={editor.item?.title}
                />
              </label>
              {!editor.item && (
                <>
                  <label>
                    {c.firstNote}
                    <textarea name="first" rows={2} />
                  </label>
                  <LinkSelector
                    title={c.linkDirections}
                    ready={draft.ready}
                    choices={choices}
                    language={language}
                    create={c.newDirection}
                  />
                </>
              )}
            </>
          ) : (
            <FutureNoteFields note={editor.event} language={language} />
          )}
        </fieldset>
        {notice && (
          <p tabIndex={-1} role="alert">
            {notice}
          </p>
        )}
        {draft.loadFailed && (
          <button type="button" onClick={draft.retry}>
            {c.retry}
          </button>
        )}
        <div className="future-editor-footer">
          {!discarding && (
            <div className="future-draft-status">
              {allowed && <span className="future-note-privacy">{c.allowed}</span>}
              {draft.message && (
                <span role={draft.conflict ? 'alert' : 'status'}>{draft.message}</span>
              )}
            </div>
          )}
          {draft.hasDraft &&
            !draft.saved &&
            (discarding ? (
              <div className="future-discard">
                <p id={discardDescription}>
                  {draft.conflict
                    ? zh
                      ? '只放弃本页修改，保留其他页面的内容。'
                      : 'Discard edits in this tab only.'
                    : zh
                      ? '删除本机草稿，已保存的内容不变。'
                      : 'Delete the local draft and leave saved content unchanged.'}
                </p>
                <button
                  type="button"
                  ref={cancelDiscard}
                  aria-describedby={discardDescription}
                  disabled={pending}
                  onClick={() => setDiscarding(false)}
                >
                  {c.cancel}
                </button>
                <button
                  type="button"
                  className="future-danger"
                  aria-describedby={discardDescription}
                  disabled={pending}
                  onClick={() => void leave(true)}
                >
                  {zh ? '确认放弃' : 'Confirm discard'}
                </button>
              </div>
            ) : (
              <button
                className="future-discard-trigger"
                ref={discardButton}
                type="button"
                disabled={pending}
                onClick={() => setDiscarding(true)}
              >
                {zh ? '放弃修改' : 'Discard changes'}
              </button>
            ))}
        </div>
        {!note && !discarding && (
          <div className="future-editor-buttons">
            <button type="button" disabled={pending} onClick={() => void leave()}>
              {draft.hasDraft ? (zh ? '关闭' : 'Close') : c.cancel}
            </button>
            <button className="future-cta" type="submit" disabled={saveDisabled}>
              {c.save}
            </button>
          </div>
        )}
      </form>
    </FutureModal>
  );
}
