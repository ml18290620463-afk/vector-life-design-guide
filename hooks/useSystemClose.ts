import { useLayoutEffect, useRef, useState } from 'react';
type Watcher = { destroy(): void; onclose: (() => void) | null };

// Non-native surfaces handle a platform close request without adding browser history.
// A request can dismiss just one nested decision, so re-arm while still open.
export function useSystemClose(active: boolean, close: () => void) {
  const latest = useRef(close);
  const [version, rearm] = useState(0);
  useLayoutEffect(() => {
    latest.current = close;
  }, [close]);
  useLayoutEffect(() => {
    if (!active) return;
    const Watch = (window as Window & { CloseWatcher?: new () => Watcher }).CloseWatcher;
    if (!Watch) return;
    const watcher = new Watch();
    watcher.onclose = () => {
      latest.current();
      rearm((v) => v + 1);
    };
    return () => watcher.destroy();
  }, [active, version]);
}
