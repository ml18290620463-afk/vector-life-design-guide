import { useEffect, useRef, useState, type RefObject } from 'react';
import { futureCopy } from './futureCopy';
import { loadFutureDrafts, saveFutureDraft } from '../../services/futureDraftRepository';

export function useFutureFormDraft(
  key: string,
  editing: boolean,
  form: RefObject<HTMLFormElement | null>,
  language: 'zh' | 'en' = 'zh',
) {
  const copy = futureCopy[language];
  const [attempt, setAttempt] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saved, setSaved] = useState(false);
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState('');
  const revision = useRef(0);
  const committed = useRef(false);
  const submitting = useRef(false);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  useEffect(() => {
    if (!editing) return;
    let active = true;
    setReady(false);
    setLoadFailed(false);
    void loadFutureDrafts()
      .then((row) => {
        if (!active) return;
        revision.current = row.revision;
        const draft = row.drafts[key];
        if (draft && form.current) {
          for (const [name, value] of Object.entries(draft.fields)) {
            const element = form.current.elements.namedItem(name);
            if (
              element instanceof HTMLInputElement ||
              element instanceof HTMLTextAreaElement ||
              element instanceof HTMLSelectElement
            )
              if (element instanceof HTMLInputElement && element.type === 'checkbox')
                element.checked = value === 'private';
              else element.value = value;
          }
          const privacy = form.current.elements.namedItem('private');
          if (privacy instanceof HTMLInputElement)
            privacy.checked =
              (draft.fields.private ?? draft.fields.privacy ?? 'private') !== 'allowed';
          setMessage(copy.draftRestored);
        }
        setReady(true);
      })
      .catch((error) => {
        if (active) {
          setLoadFailed(true);
          setMessage(String(error instanceof Error ? error.message : error));
        }
      });
    return () => {
      active = false;
    };
  }, [key, editing, form, attempt, copy.draftRestored]);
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
    setMessage(copy.draftSaving);
    // Retry transient failures with the same revision; conflicts still reject without overwriting.
    queue.current = queue.current
      .catch(() => undefined)
      .then(async () => {
        const row = await saveFutureDraft(key, { fields, updatedAt: Date.now() }, revision.current);
        revision.current = row.revision;
        setMessage(copy.draftSaved);
      });
    void queue.current.catch((error) =>
      setMessage(error instanceof Error ? error.message : copy.draftFailed),
    );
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
      setMessage(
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
    loadFailed,
    retry: () => setAttempt((value) => value + 1),
    message,
    changed,
    finish,
  };
}
