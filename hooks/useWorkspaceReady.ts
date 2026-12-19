import { createContext, useContext, useLayoutEffect } from 'react';

// The initial editor reports readiness only after its local draft has settled.
export const WorkspaceReady = createContext<(() => void) | null>(null);

export function useWorkspaceReady(ready: boolean) {
  const reveal = useContext(WorkspaceReady);
  useLayoutEffect(() => {
    if (ready) reveal?.();
  }, [ready, reveal]);
}
