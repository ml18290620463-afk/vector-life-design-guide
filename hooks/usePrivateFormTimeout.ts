import { useEffect } from 'react';

/** A pending file picker or clipboard prompt still counts towards the idle limit.
 * Unmounting the gate discards its unpublished space and all input state. */
export function usePrivateFormTimeout(sensitive: boolean, busy: boolean, onExpire: () => void) {
  useEffect(() => {
    if (!sensitive || busy) return;
    const lifetime = 5 * 60_000;
    let last = Date.now();
    let timer = 0;
    const check = () => {
      const elapsed = Date.now() - last;
      if (elapsed < 0 || elapsed >= lifetime) {
        window.clearTimeout(timer);
        onExpire();
        return true;
      }
      return false;
    };
    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(
        () => {
          if (!check()) schedule();
        },
        Math.max(100, lifetime - (Date.now() - last)),
      );
    };
    const activity = () => {
      if (document.hidden || check()) return;
      last = Date.now();
      schedule();
    };
    const events = ['pointerdown', 'keydown', 'input', 'wheel', 'touchstart'];
    for (const name of events)
      document.addEventListener(name, activity, { capture: true, passive: true });
    document.addEventListener('visibilitychange', check, true);
    window.addEventListener('focus', check, true);
    schedule();
    return () => {
      window.clearTimeout(timer);
      for (const name of events) document.removeEventListener(name, activity, true);
      document.removeEventListener('visibilitychange', check, true);
      window.removeEventListener('focus', check, true);
    };
  }, [sensitive, busy, onExpire]);
}
