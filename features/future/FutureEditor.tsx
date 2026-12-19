import { ChevronDown, ChevronLeft, Lock, Plus, Sparkles } from 'lucide-react';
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

type Choice = Pick<Direction, 'id' | 'title'> & { endedAt?: number };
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
  onReflectNote,
  flushComposeDraft,
  submit,
  close,
}: {
  editor: Editor;
  choices?: Choice[];
  language: 'zh' | 'en';
  busy: boolean;
  notice: string;
  flushComposeDraft?: () => Promise<unknown>;
  onReflectNote?: (item: Progress, note: ProgressNote) => void;
  submit: (data: FormData) => Promise<boolean | ProgressNote>;
  close: () => void;
}) {
  const c = futureCopy[language];
  const composing = useRef(false);
  const [edited, setEdited] = useState(false);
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
  const savedNote = useRef<ProgressNote | undefined>(undefined);
  const zh = language === 'zh';
  const note = editor.kind === 'note';
  const allowed = note && editor.item.aiVisibility === 'allowed';
  const VisibilityIcon = allowed ? Sparkles : Lock;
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
  const leave = async (discard = false) => {
    if (pending) return;
    if (!discard && discarding) {
      setDiscarding(false);
      return;
    }
    if (!draft.hasDraft || draft.saved) {
      close();
      return;
    }
    setLeaving(true);
    if (await draft.leave(discard)) close();
    else {
      setLeaving(false);
      setDiscarding(false);
    }
  };
  const changedNote = (data: FormData) =>
    editor.kind === 'note' &&
    (String(data.get('text') ?? '').trim() !== editor.event.content || !!data.get('noteTag'));
  useEffect(() => {
    if (draft.ready && form.current && editor.kind === 'note') {
      const fields = form.current;
      setEdited(
        fields.querySelector<HTMLTextAreaElement>('[name="text"]')?.value.trim() !==
          editor.event.content ||
          !!fields.querySelector<HTMLSelectElement>('[name="noteTag"]')?.value,
      );
    }
  }, [draft.ready, editor]);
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
        onChange={(e) => {
          draft.changed();
          setEdited(changedNote(new FormData(e.currentTarget)));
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
          if (composing.current || pending || discarding || !draft.ready) return;
          const data = new FormData(e.currentTarget);
          const reflect =
            (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'reflect';
          setSubmitting(true);
          const saved = await draft.finish(async () => {
            if (editor.kind === 'note' && !changedNote(data)) return !reflect;
            const result = await submit(data);
            if (typeof result === 'object') savedNote.current = result;
            return !!result;
          });
          setSubmitting(false);
          if (!saved) return;
          close();
          if (reflect && editor.kind === 'note' && savedNote.current)
            onReflectNote?.(editor.item, savedNote.current);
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
              <button
                type="submit"
                className="future-cta"
                disabled={pending || discarding || !draft.ready}
              >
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
            <FutureNoteFields
              note={editor.event}
              language={language}
              reflect={!!onReflectNote && edited}
            />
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
              {note && (
                <span className="future-note-privacy">
                  <VisibilityIcon size={14} aria-hidden="true" />
                  {allowed ? c.allowed : c.private}
                </span>
              )}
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
            <button className="future-cta" type="submit" disabled={pending || !draft.ready}>
              {c.save}
            </button>
          </div>
        )}
      </form>
    </FutureModal>
  );
}
