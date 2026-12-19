import { useBeforeVaultLock } from '../../hooks/useVaultLock';
import { useCallback, useEffect, useRef, useState } from 'react';
import { loadFutureDrafts, saveFutureDraft } from '../../services/futureDraftRepository';

export function useProgressComposeDraft(draftKey: string, protectedVault: boolean) {
  const [drafts, setDrafts] = useState(() => new Map<string, string>());
  const [storedIds, setStoredIds] = useState<Set<string>>(() => new Set());
  const [failedKey, setFailedKey] = useState<string>();
  const failedWrite = useRef<string | undefined>(undefined);
  const draftQueue = useRef<Promise<unknown>>(Promise.resolve());
  useBeforeVaultLock(async () => {
    await draftQueue.current;
    return !failedWrite.current;
  });
  const [loadError, setLoadError] = useState<string>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (protectedVault) {
      failedWrite.current = undefined;
      setFailedKey(undefined);
      setDrafts(new Map());
      setStoredIds(new Set());
      setLoadError(undefined);
    }
  }, [protectedVault]);

  useEffect(() => {
    if (protectedVault) return;
    let active = true;
    void draftQueue.current
      .then(() => loadFutureDrafts())
      .then((row) => {
        if (!active) return;
        if (!draftKey) {
          const prefix = 'v2:progress:compose:';
          const ids = new Set<string>();
          for (const [key, draft] of Object.entries(row.drafts)) {
            if (key.startsWith(prefix) && draft?.fields?.text?.trim())
              ids.add(key.slice(prefix.length));
          }
          setStoredIds(ids);
          return;
        }
        const savedText = row.drafts['v2:progress:compose:' + draftKey]?.fields?.text;
        if (savedText) {
          setDrafts((previous) => {
            if (previous.has(draftKey)) return previous;
            const next = new Map(previous);
            next.set(draftKey, savedText);
            return next;
          });
        }
      })
      .catch(() => {
        if (active) setLoadError(draftKey);
      });
    return () => {
      active = false;
    };
  }, [draftKey, protectedVault, attempt]);

  const persist = useCallback((id: string, value: string) => {
    if (!id) return;
    draftQueue.current = draftQueue.current
      .catch(() => undefined)
      .then(async () => {
        const row = await loadFutureDrafts();
        const key = 'v2:progress:compose:' + id;
        if (!value && !row.drafts[key]) return;
        await saveFutureDraft(
          key,
          value ? { fields: { text: value }, updatedAt: Date.now() } : null,
          row.revision,
        );
      })
      .then(() => {
        if (failedWrite.current === id) {
          failedWrite.current = undefined;
          setFailedKey(undefined);
        }
      })
      .catch(() => {
        failedWrite.current = id;
        setFailedKey(id);
      });
  }, []);

  const writeDraft = useCallback(
    (value: string) => {
      setDrafts((previous) => {
        const next = new Map(previous);
        next.set(draftKey, value);
        return next;
      });
      persist(draftKey, value);
    },
    [draftKey, persist],
  );

  const flushComposeDraft = useCallback(() => draftQueue.current, []);
  const retryDraft = () => {
    if (loadError === draftKey && !drafts.has(draftKey)) {
      setLoadError(undefined);
      setAttempt((previous) => previous + 1);
    } else writeDraft(drafts.get(draftKey) ?? '');
  };
  return {
    drafts,
    hasDraft: (id: string) => (drafts.has(id) ? !!drafts.get(id)?.trim() : storedIds.has(id)),
    writeDraft,
    retryDraft,
    flushComposeDraft,
    draftError:
      !!draftKey && (draftKey === failedKey || (draftKey === loadError && !drafts.has(draftKey))),
  };
}
