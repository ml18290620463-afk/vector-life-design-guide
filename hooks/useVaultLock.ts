import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  accountChannelName,
  accountLocalStorage,
  accountSessionStorage,
} from '../services/accountScope';
import { AppState } from '../types';
import {
  activeSpace,
  announceSpaceLock,
  spaceLockSignal,
  spaceDatabase,
} from '../services/spaceSession';

type Flush = () => unknown | Promise<unknown>;
type Register = (flush: Flush) => () => void;

// Only the current workspace can contribute pending writes. The demo never
// registers a callback and no draft data is sent through the lock channel.
export const VaultLockContext = createContext<{
  register: Register;
  lockVault?: () => void;
} | null>(null);

export const useLockVaultAction = () => useContext(VaultLockContext)?.lockVault;

export function useBeforeVaultLock(flush: Flush, enabled = true) {
  const register = useContext(VaultLockContext)?.register;
  useEffect(() => (enabled ? register?.(flush) : undefined), [register, flush, enabled]);
}

export function useVaultLock(active: boolean, setAppState: (state: AppState) => void) {
  const writers = useRef(new Set<Flush>());
  const inFlight = useRef(false);
  const channel = useRef<BroadcastChannel | null>(null);
  const [locking, setLocking] = useState(false);
  const [draftWarning, setDraftWarning] = useState(false);
  const register = useCallback((flush: Flush) => {
    writers.current.add(flush);
    return () => {
      writers.current.delete(flush);
    };
  }, []);

  const lock = useCallback(
    async (broadcast: boolean) => {
      if (!active || inFlight.current) return;
      inFlight.current = true;
      // Unmount private views immediately, including dialogs and portalled media.
      // Let pending encrypted writes use the current session for a bounded time.
      setLocking(true);
      if (broadcast) {
        const session = activeSpace();
        if (session) announceSpaceLock(session.slots.id);
        try {
          channel.current?.postMessage('lock');
        } catch {
          // A suspended/closed channel must never prevent locking this tab.
        }
      }
      let timeout: number | undefined;
      try {
        const writes = Array.from(writers.current, async (flush) => flush());
        const completed = Promise.allSettled(writes).then((results) =>
          results.every((item) => item.status === 'fulfilled' && item.value !== false),
        );
        const limit = new Promise<boolean>((resolve) => {
          timeout = window.setTimeout(() => resolve(false), 5000);
        });
        const failed = !(await Promise.race([completed, limit]));
        setDraftWarning(failed);
        if (failed) window.dispatchEvent(new Event('vector:lock-write-warning'));
      } finally {
        window.clearTimeout(timeout);
        setAppState(AppState.LOGIN);
        setLocking(false);
        inFlight.current = false;
      }
    },
    [active, setAppState],
  );

  useEffect(() => {
    if (!active || typeof BroadcastChannel === 'undefined') return;
    let tab: BroadcastChannel;
    try {
      tab = new BroadcastChannel(accountChannelName() + ':lock');
    } catch {
      return;
    }
    channel.current = tab;
    tab.onmessage = ({ data }) => {
      if (data === 'lock') void lock(false);
    };
    return () => {
      tab.close();
      channel.current = null;
    };
  }, [active, lock]);

  useEffect(() => {
    if (!active) return;
    const timeout = 5 * 60_000;
    let last = Date.now();
    let timer = 0;
    const root = document.documentElement;
    const session = activeSpace();
    const signal = session && spaceLockSignal(session.slots.id);
    const readSignal = () => {
      try {
        return signal ? window.localStorage.getItem(signal) : null;
      } catch {
        return null;
      }
    };
    const initialSignal = readSignal();
    const onStorage = (event: StorageEvent) => {
      if (session && event.key === spaceDatabase(session.slots.id) + '-erase') {
        try {
          accountSessionStorage.clear();
        } finally {
          setAppState(AppState.LOGIN);
        }
        return;
      }
      if (signal && (event.key === signal || event.key === null)) void lock(false);
    };
    let checking = 0;
    const reveal = async () => {
      const check = ++checking;
      try {
        if (
          session &&
          (readSignal() !== initialSignal ||
            !(await (await import('../services/spaceDirectory')).directoryMatches(session)))
        ) {
          if (check === checking) void lock(false);
          return;
        }
        if (check === checking && !document.hidden && !inFlight.current && !expire()) {
          delete root.dataset.privateHidden;
          schedule();
        }
      } catch {
        if (check === checking) void lock(false);
      }
    };
    const hide = () => {
      root.dataset.privateHidden = 'true';
    };
    const expire = () => {
      const elapsed = Date.now() - last;
      if (elapsed >= timeout || elapsed < 0) {
        hide();
        void lock(false);
        return true;
      }
      return false;
    };
    const schedule = () => {
      clearTimeout(timer);
      timer = window.setTimeout(
        () => {
          if (!expire()) schedule();
        },
        Math.max(100, timeout - (Date.now() - last)),
      );
    };
    const activity = () => {
      if (document.hidden || inFlight.current || expire()) return;
      last = Date.now();
      schedule();
    };
    const visibility = () => {
      if (document.hidden) {
        hide();
        try {
          if (accountLocalStorage.getItem('vector:lock-on-hide') === '1') void lock(true);
        } catch {
          void lock(false);
        }
      } else if (!inFlight.current && !expire()) {
        void reveal();
      }
    };
    const leave = () => {
      hide();
      void lock(false);
    };
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) leave();
      else visibility();
    };
    const inputs = ['pointerdown', 'keydown', 'input', 'wheel', 'touchstart'];
    for (const input of inputs)
      document.addEventListener(input, activity, { capture: true, passive: true });
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', leave);
    window.addEventListener('storage', onStorage);
    window.addEventListener('pageshow', restore);
    window.addEventListener('focus', visibility);
    schedule();
    visibility();
    return () => {
      checking++;
      clearTimeout(timer);
      delete root.dataset.privateHidden;
      window.removeEventListener('storage', onStorage);
      for (const input of inputs) document.removeEventListener(input, activity, true);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', leave);
      window.removeEventListener('pageshow', restore);
      window.removeEventListener('focus', visibility);
    };
  }, [active, lock, setAppState]);

  const controls = useMemo(
    () => ({
      register,
      lockVault: active ? () => void lock(true) : undefined,
    }),
    [active, lock, register],
  );
  return { controls, locking, draftWarning };
}
