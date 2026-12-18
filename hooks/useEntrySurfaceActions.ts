import { useCallback, useEffect, useState } from 'react';
import { AppState, type DiaryEntry } from '../types';
import type { MobileMainTab } from '../features/mobile/types';
import { generateSecureId } from '../services/idGenerator';

type EntryPayload = Omit<DiaryEntry, 'id' | 'createdAt' | 'isLocked'> & { id?: string };

type UseEntrySurfaceActionsOptions = {
  addEntry: (data: EntryPayload & { id?: string }) => Promise<DiaryEntry>;
  appState: AppState;
  navigate: (tab: MobileMainTab) => void;
};

export const useEntrySurfaceActions = ({
  addEntry,
  appState,
  navigate,
}: UseEntrySurfaceActionsOptions) => {
  // Only carry an identifier across modules. Resolve the source from the
  // current session's readable entries, never from a stored copy of the text.
  const [sourceEntryId, setSourceEntryId] = useState<string>();
  const closeSource = useCallback(() => setSourceEntryId(undefined), []);
  useEffect(() => {
    if (appState !== AppState.PAST) closeSource();
  }, [appState, closeSource]);

  const persistNowRecord = useCallback(
    async (payload: EntryPayload) => {
      const id = payload.id ?? generateSecureId();
      return addEntry({ ...payload, id });
    },
    [addEntry],
  );

  const selectEntry = useCallback(
    (entry: DiaryEntry) => {
      if (entry.isLocked || (entry.unlockAt && entry.unlockAt > Date.now())) return;
      setSourceEntryId(entry.id);
      if (appState !== AppState.PAST) navigate('past');
    },
    [appState, navigate],
  );

  return {
    sourceEntryId,
    closeSource,
    handleMintEntry: persistNowRecord,
    handlePersistNowRecord: persistNowRecord,
    handleSelectEntry: selectEntry,
  };
};
