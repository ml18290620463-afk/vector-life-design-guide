import { useBeforeVaultLock } from '../../hooks/useVaultLock';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useTransientState } from '../../hooks/useTransientState';
import { accountSessionStorage } from '../../services/accountScope';
import { futureCopy } from './futureCopy';
import { loadFutureDrafts, saveFutureDraft } from '../../services/futureDraftRepository';

// A tab keeps only the acknowledgement flag, never draft content.
function firstPlainDraftInTab() {
  const key = 'vector:future:plain-draft-notice';
  try {
    if (accountSessionStorage.getItem(key)) return false;
    accountSessionStorage.setItem(key, '1');
  } catch {
    // With session storage blocked, still limit the notice to once per editor.
  }
  return true;
}

export function useFutureFormDraft(
  key: string,
  editing: boolean,
  form: RefObject<HTMLFormElement | null>,
  language: 'zh' | 'en' = 'zh',
  flushComposeDraft?: () => Promise<unknown>,
) {
  const copy = futureCopy[language];
  const [attempt, setAttempt] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const [hasDraft, setHasDraft] = useState(false);
  const [saved, setSaved] = useState(false);
  const [ready, setReady] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const { value: hint, showValue: showHint, setValue: setHint } = useTransientState('');
  const plainDraftChecked = useRef(false);
  const revision = useRef(0);
  const latestEdit = useRef(0);
  const committed = useRef(false);
  const submitting = useRef(false);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  useBeforeVaultLock(() => queue.current);
  useEffect(() => {
    if (!editing) return;
    let active = true;
    setReady(false);
    setLoadFailed(false);
    // Compose and editor drafts share one revision. Pending sends must finish clearing
    // their draft before an editor can capture the next revision.
    void Promise.resolve(flushComposeDraft?.())
      .then(() => loadFutureDrafts())
      .then((row) => {
        if (!active) return;
        revision.current = row.revision;
        setErrorMessage('');
        const draft = row.drafts[key];
        if (draft && form.current) {
          for (const [name, value] of Object.entries(draft.fields)) {
            const element = form.current.elements.namedItem(name);
            if (
              element instanceof HTMLInputElement ||
              element instanceof HTMLTextAreaElement ||
              element instanceof HTMLSelectElement
            ) {
              if (element instanceof HTMLInputElement && element.type === 'checkbox')
                element.checked = name === 'private' ? value === 'private' : value === 'on';
              else element.value = value;
            }
          }
          const privacy = form.current.elements.namedItem('private');
          if (privacy instanceof HTMLInputElement)
            privacy.checked =
              (draft.fields.private ?? draft.fields.privacy ?? 'private') !== 'allowed';
          setHasDraft(true);
          plainDraftChecked.current = !row.encrypted;
          showHint(
            !row.encrypted && firstPlainDraftInTab()
              ? copy.draftRestoredUnencrypted
              : copy.draftRestored,
          );
        }
        setReady(true);
      })
      .catch((error) => {
        if (active) {
          setLoadFailed(true);
          setErrorMessage(String(error instanceof Error ? error.message : error));
        }
      });
    return () => {
      active = false;
    };
  }, [
    key,
    editing,
    form,
    attempt,
    copy.draftRestored,
    copy.draftRestoredUnencrypted,
    showHint,
    flushComposeDraft,
  ]);
  const changed = () => {
    if (!ready || committed.current || !form.current) return;
    const fields = Object.fromEntries(
      Array.from(new FormData(form.current).entries()).map(([name, value]) => [
        name,
        String(value),
      ]),
    );
    const privacy = form.current.elements.namedItem('private');
    if (privacy instanceof HTMLInputElement)
      fields.private = privacy.checked ? 'private' : 'allowed';
    for (const element of Array.from(form.current.elements)) {
      if (element instanceof HTMLInputElement && element.name.startsWith('link:'))
        fields[element.name] = element.checked ? 'on' : 'off';
    }
    const edit = ++latestEdit.current;
    setHasDraft(true);
    // Retry transient failures with the same revision; conflicts still reject without overwriting.
    queue.current = queue.current
      .catch(() => undefined)
      .then(async () => {
        const row = await saveFutureDraft(key, { fields, updatedAt: Date.now() }, revision.current);
        revision.current = row.revision;
        if (edit !== latestEdit.current) return;
        setErrorMessage('');
        if (!row.encrypted && !plainDraftChecked.current && !submitting.current) {
          plainDraftChecked.current = true;
          if (firstPlainDraftInTab()) showHint(copy.draftUnencrypted);
        }
      });
    void queue.current.catch((error) => {
      if (edit !== latestEdit.current) return;
      setHint('');
      setErrorMessage(error instanceof Error ? error.message : copy.draftFailed);
    });
  };
  // Wait for queued writes before closing. Keep the editor visible if its latest draft failed.
  const leave = async (discard: boolean) => {
    if (submitting.current || committed.current) return false;
    try {
      await queue.current.catch((cause) => {
        if (!discard) throw cause;
      });
      if (discard) await saveFutureDraft(key, null, revision.current);
      return true;
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : copy.draftFailed);
      return false;
    }
  };
  const finish = async (save: () => Promise<boolean | void> | boolean | void) => {
    if (submitting.current) return false;
    submitting.current = true;
    try {
      changed();
      await queue.current;
      if (committed.current || (await save())) {
        committed.current = true;
        setSaved(true);
        const row = await saveFutureDraft(key, null, revision.current);
        revision.current = row.revision;
        return true;
      }
      return false;
    } catch (error) {
      setErrorMessage(
        committed.current
          ? copy.draftCleanupFailed
          : error instanceof Error
            ? error.message
            : copy.draftFailed,
      );
      return false;
    } finally {
      submitting.current = false;
    }
  };
  return {
    ready,
    saved,
    leave,
    hasDraft,
    loadFailed,
    retry: () => setAttempt((value) => value + 1),
    message: errorMessage || hint,
    changed,
    finish,
  };
}
