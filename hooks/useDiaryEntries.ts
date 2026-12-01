import { useCallback, type Dispatch, type SetStateAction, type MutableRefObject } from 'react';
import type { DiaryEntry, Principle, PatternPrincipleLink } from '../types';
import { appendEntrySupplement } from '../services/entryIntegrity';
import { DiaryStorageKeys, getDiaryStorageKeys, removeDiaryMirror } from '../services/diaryStorage';
import { generateSecureId } from '../services/idGenerator';
import { vaultTransaction } from '../services/vaultTransaction';
import { stateFrom } from '../services/futureRepository';
import { deleteSourceEntries } from '../services/sourceDeletion';

type Setter<T> = Dispatch<SetStateAction<T>>;
interface Options {
  userId: string | undefined;
  entries: DiaryEntry[];
  entriesRef: MutableRefObject<DiaryEntry[]>;
  setEntries: Setter<DiaryEntry[]>;
  setPrinciples: Setter<Principle[]>;
  setPatternPrincipleLinks: Setter<PatternPrincipleLink[]>;
  persistEntries: (entries: DiaryEntry[]) => Promise<void>;
}
export const useDiaryEntries = ({
  userId,
  entries,
  entriesRef,
  setEntries,
  setPrinciples,
  setPatternPrincipleLinks,
  persistEntries,
}: Options) => {
  // `data.id` is optional so Now can pre-mint ids for record/material
  // flows while ordinary callers can still let the store mint one.
  const addEntry = useCallback(
    async (data: Omit<DiaryEntry, 'id' | 'createdAt' | 'isLocked'> & { id?: string }) => {
      const now = Date.now();
      const newEntry: DiaryEntry = {
        createdAt: now,
        updatedAt: now,
        isLocked: false,
        isArchived: false,
        migrated: false,
        archivedToShip: false,
        ...data,
        id: data.id ?? generateSecureId(),
      };
      // Phase 4 §4.a-1 — first real entry prunes seeded samples
      // (option C in services/sampleEntries.ts). isSample additions
      // (e.g. future re-seed flow) leave samples alone.
      const existing = data.id
        ? entriesRef.current.find((entry) => entry.id === data.id)
        : undefined;
      if (existing) return existing;
      const baseEntries = newEntry.isSample
        ? entriesRef.current
        : entriesRef.current.filter((e) => !e.isSample);
      const nextEntries = [newEntry, ...baseEntries];
      await persistEntries(nextEntries);
      return newEntry;
    },
    [entriesRef, persistEntries],
  );

  const updateEntry = useCallback(
    async (updatedEntry: DiaryEntry) => {
      const now = Date.now();
      const nextEntries = entries.map((entry) =>
        entry.id === updatedEntry.id ? { ...updatedEntry, updatedAt: now } : entry,
      );
      await persistEntries(nextEntries);
    },
    [entries, persistEntries],
  );

  const appendSupplement = useCallback(
    async (
      entryId: string,
      content: string,
      supplementId: string,
      password?: string | null,
      aiVisibility: 'private' | 'allowed' = 'private',
    ) => {
      const keys = getDiaryStorageKeys(userId);
      const saved = await appendEntrySupplement(
        keys,
        entryId,
        content,
        supplementId,
        password,
        aiVisibility,
      );
      entriesRef.current = saved;
      setEntries(saved);
      removeDiaryMirror(keys.entries);
      removeDiaryMirror(keys.backup);
    },
    [entriesRef, setEntries, userId],
  );

  const bulkUpdateEntries = useCallback(
    async (updatedEntries: DiaryEntry[]) => {
      const now = Date.now();
      const updatedEntriesMap = new Map(
        updatedEntries.map((entry) => [entry.id, { ...entry, updatedAt: now }]),
      );
      const nextEntries = entries.map((entry) => updatedEntriesMap.get(entry.id) || entry);
      await persistEntries(nextEntries);
    },
    [entries, persistEntries],
  );

  const deleteEntries = useCallback(
    async (ids: string[], retainDerivedKnowledge = false, retainGoalProgress?: boolean) => {
      if (!ids.length) return;
      const linked = await vaultTransaction(
        [DiaryStorageKeys.future],
        (v) =>
          stateFrom(v[DiaryStorageKeys.future]).events.some(
            (e) => e.sourceEntryId && ids.includes(e.sourceEntryId),
          ),
        true,
      );
      const retain =
        retainGoalProgress ??
        (linked
          ? window.confirm(
              '是否保留这些记录已计入的目标进度？\n\n确定：保留进度并解除记录关联。取消：撤回相应进度。',
            )
          : false);
      await deleteSourceEntries(ids, retainDerivedKnowledge, retain);
      const keys = getDiaryStorageKeys(userId);
      const values = await vaultTransaction(
        [keys.entries, keys.principles, keys.patternPrincipleLinks],
        (v) => v,
        true,
      );
      entriesRef.current = values[keys.entries] as DiaryEntry[];
      setEntries(entriesRef.current);
      setPrinciples(values[keys.principles] as Principle[]);
      setPatternPrincipleLinks(values[keys.patternPrincipleLinks] as PatternPrincipleLink[]);
    },
    [entriesRef, setEntries, setPatternPrincipleLinks, setPrinciples, userId],
  );

  const deleteEntry = useCallback(
    async (id: string, retainDerivedKnowledge = false, retainGoalProgress?: boolean) => {
      await deleteEntries([id], retainDerivedKnowledge, retainGoalProgress);
    },
    [deleteEntries],
  );

  const archiveEntry = useCallback(
    async (id: string) => {
      const now = Date.now();
      const nextEntries = entries.map((entry) =>
        entry.id === id
          ? { ...entry, isArchived: true, archivedToShip: true, updatedAt: now }
          : entry,
      );
      await persistEntries(nextEntries);
    },
    [entries, persistEntries],
  );

  const unarchiveEntry = useCallback(
    async (id: string) => {
      const now = Date.now();
      const nextEntries = entries.map((entry) =>
        entry.id === id
          ? { ...entry, isArchived: false, archivedToShip: false, updatedAt: now }
          : entry,
      );
      await persistEntries(nextEntries);
    },
    [entries, persistEntries],
  );

  return {
    addEntry,
    updateEntry,
    appendSupplement,
    bulkUpdateEntries,
    deleteEntries,
    deleteEntry,
    archiveEntry,
    unarchiveEntry,
  };
};
