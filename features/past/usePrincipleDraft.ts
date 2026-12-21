import { useLayoutEffect, useRef, useState } from 'react';
import { useBeforeVaultLock } from '../../hooks/useVaultLock';
import { activeSpace, checkSession } from '../../services/spaceSession';
import {
  loadFutureDrafts,
  saveFutureDraft,
  type FutureDraft,
} from '../../services/futureDraftRepository';

// Only writing is restored. A visibility change always needs a fresh decision.
export function usePrincipleDraft(
  key: string | undefined,
  fields: Record<string, string>,
  dirty: boolean,
  busy: boolean,
  restore: (fields: Record<string, string>) => void,
) {
  const session = activeSpace();
  const [failed, setFailed] = useState(false);
  const snapshot = useRef({ fields, dirty, restore });
  const controller = useRef<
    { flush: () => Promise<boolean>; clear: () => Promise<boolean> } | undefined
  >(undefined);
  useLayoutEffect(() => {
    snapshot.current = { fields, dirty, restore };
  });
  useLayoutEffect(() => {
    if (!key || !session) return;
    let live = true,
      closing = false,
      ready = false;
    let previous: FutureDraft | null = null;
    let revision = 0;
    setFailed(false);
    // Another live editor owns its draft. Never import or clear its text during
    // a permission-only change from this tab.
    let release: (() => void) | undefined;
    const ownsDraft = navigator.locks
      ? new Promise<boolean>((resolve) => {
          void navigator.locks
            .request(
              'vector-draft:' + session.slots.id + ':' + key,
              { ifAvailable: true },
              (lock) => {
                resolve(Boolean(lock) && live);
                if (lock && live)
                  return new Promise<void>((done) => {
                    release = done;
                  });
              },
            )
            .catch(() => resolve(false));
        })
      : Promise.resolve(true);
    let queue = ownsDraft
      .then(async (owned) => {
        if (!owned || !live) return false;
        checkSession(session);
        const row = await loadFutureDrafts();
        checkSession(session);
        revision = row.revision;
        previous = row.drafts[key] ?? null;
        if (previous && live && !closing) {
          if (snapshot.current.dirty) throw new Error('Editor already changed');
          snapshot.current.restore(previous.fields);
        }
        ready = true;
        return true;
      })
      .catch(() => {
        if (live) setFailed(true);
        return false;
      });
    function write(next: FutureDraft | null) {
      queue = queue
        .then(async () => {
          if (!ready) {
            if (next && live) setFailed(true);
            return !next;
          }
          checkSession(session);
          if (JSON.stringify(previous?.fields) === JSON.stringify(next?.fields)) return true;
          const saved = await saveFutureDraft(key!, next, revision, { previous });
          previous = next;
          revision = saved.revision;
          if (live) setFailed(false);
          return true;
        })
        .catch(() => {
          if (live) setFailed(true);
          return false;
        });
      return queue;
    }
    const flush = () => {
      if (closing) return queue;
      const current = snapshot.current;
      if (!ready && !current.dirty) return queue;
      return write(current.dirty ? { fields: current.fields, updatedAt: Date.now() } : null);
    };
    controller.current = {
      flush,
      clear: () => {
        closing = true;
        return write(null);
      },
    };
    const background = () => {
      if (document.hidden) void flush();
    };
    document.addEventListener('visibilitychange', background);
    return () => {
      document.removeEventListener('visibilitychange', background);
      live = false;
      void queue.finally(() => release?.());
      controller.current = undefined;
    };
  }, [key, session]);
  const serialized = JSON.stringify(fields);
  useLayoutEffect(() => {
    if (!key || !session || busy) return;
    const timer = window.setTimeout(() => void controller.current?.flush(), 350);
    return () => window.clearTimeout(timer);
  }, [key, session, serialized, dirty, busy]);
  useBeforeVaultLock(
    async () => !busy && (controller.current ? await controller.current.flush() : !dirty),
    !!key,
  );
  return { failed, clear: () => controller.current?.clear() ?? Promise.resolve(true) };
}
