import { useRef } from 'react';
import type { Direction } from '../../types/futureDirection';
import type { ActionDraftContext } from '../../types/future';
import { SilkModal } from '../../components/silk/SilkModal';
import { useFutureFormDraft } from './useFutureFormDraft';
import { futureCopy } from './futureCopy';
export type Editor =
  | { kind: 'direction'; direction?: Direction; context?: ActionDraftContext }
  | { kind: 'step' | 'advance' | 'obstacle'; direction: Direction };
export function FutureEditor({
  editor,
  language,
  busy,
  notice,
  submit,
  close,
}: {
  editor: Editor;
  language: 'zh' | 'en';
  busy: boolean;
  notice: string;
  submit: (data: FormData) => Promise<boolean>;
  close: () => void;
}) {
  const c = futureCopy[language];
  const form = useRef<HTMLFormElement>(null);
  const draft = useFutureFormDraft(
    `v2:${editor.kind}:${editor.direction?.id ?? 'new'}`,
    true,
    form,
    language,
  );
  const title =
    editor.kind === 'direction' ? (editor.direction ? c.edit : c.newDirection) : c[editor.kind];
  return (
    <SilkModal
      open
      title={title}
      onClose={() => {
        if (!busy) close();
      }}
      className="future-editor-modal"
    >
      <form
        ref={form}
        className="future-editor-form"
        onChange={draft.changed}
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          void draft
            .finish(() => submit(data))
            .then((saved) => {
              if (saved) close();
            });
        }}
      >
        <fieldset disabled={busy || !draft.ready || draft.saved}>
          <label>
            {editor.kind === 'direction' ? c.title : title}
            <input
              placeholder={editor.kind === 'direction' ? c.titlePlaceholder : undefined}
              required
              name="text"
              defaultValue={
                editor.kind === 'direction'
                  ? editor.direction?.title
                  : editor.kind === 'step'
                    ? editor.direction.currentStep?.text
                    : ''
              }
            />
          </label>
          {editor.kind === 'direction' && (
            <>
              {(!editor.direction || editor.direction.status === 'active') && (
                <label>
                  {c.next}
                  <input
                    name="nextStep"
                    placeholder={c.stepPlaceholder}
                    defaultValue={editor.direction?.currentStep?.text ?? ''}
                  />
                </label>
              )}
              <details className="future-reason">
                <summary>{c.reasonToggle}</summary>
                <label>
                  {c.why}
                  <input
                    name="why"
                    placeholder={c.reasonPlaceholder}
                    defaultValue={editor.direction?.why ?? editor.context?.rationale}
                  />
                </label>
              </details>
              <label className="future-private-toggle">
                <input
                  type="checkbox"
                  role="switch"
                  name="private"
                  value="private"
                  defaultChecked={editor.direction?.aiVisibility !== 'allowed'}
                />
                {c.private}
              </label>
            </>
          )}
        </fieldset>
        <button type="submit" disabled={busy || !draft.ready}>
          {c.save}
        </button>
        {notice && <p role="alert">{notice}</p>}
        {draft.loadFailed && (
          <button type="button" onClick={draft.retry}>
            {c.retry}
          </button>
        )}
        <p role="status">{draft.message}</p>
        <button type="button" disabled={busy} onClick={close}>
          {c.close}
        </button>
      </form>
    </SilkModal>
  );
}
