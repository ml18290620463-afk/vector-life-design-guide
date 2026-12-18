import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { accountChannelName } from '../services/accountScope';
import { AppState } from '../types';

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
        setDraftWarning(!(await Promise.race([completed, limit])));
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

  const controls = useMemo(
    () => ({
      register,
      lockVault: active ? () => void lock(true) : undefined,
    }),
    [active, lock, register],
  );
  return { controls, locking, draftWarning };
}
