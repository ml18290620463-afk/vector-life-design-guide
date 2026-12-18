import { useCallback, type Dispatch, type SetStateAction, type MutableRefObject } from 'react';
import type { DiaryEntry } from '../types';
import { getDiaryStorageKeys, removeDiaryMirror } from '../services/diaryStorage';
import { updateRelatedEntryIds } from '../services/entryRelations';
import { vaultTransaction } from '../services/vaultTransaction';

type Options = {
  userId: string | undefined;
  entriesRef: MutableRefObject<DiaryEntry[]>;
  setEntries: Dispatch<SetStateAction<DiaryEntry[]>>;
  persistEntries: (entries: DiaryEntry[]) => Promise<void>;
};
export const useDiaryEntryPermissions = ({
  userId,
  entriesRef,
  setEntries,
  persistEntries,
}: Options) => {
  const changeAIVisibility = useCallback(
    async (entryId: string, aiVisibility: 'private' | 'allowed') => {
      const keys = getDiaryStorageKeys(userId);
      const {
        DELETION_TOMBSTONES_KEY,
        hashDeletedId,
        mergeDeletionTombstones,
        readDeletionTombstones,
      } = await import('../services/deletionTombstone');
      const occurredAt = new Date().toISOString();
      const entityIdHash = aiVisibility === 'private' ? await hashDeletedId(entryId) : null;
      const saved = await vaultTransaction(
        [keys.entries, keys.backup, DELETION_TOMBSTONES_KEY],
        (values) => {
          const current = (values[keys.entries] as DiaryEntry[] | undefined) ?? [];
          if (!current.some((e) => e.id === entryId)) throw new Error('记录已不存在');
          const changedAt = Date.parse(occurredAt);
          const next = current.map((e) =>
            e.id === entryId
              ? {
                  ...e,
                  aiVisibility,
                  updatedAt: changedAt,
                  aiConsentAt: Math.max(changedAt, (e.aiConsentAt ?? 0) + 1),
                }
              : e,
          );
          values[keys.entries] = next;
          values[keys.backup] = next;
          if (entityIdHash) {
            values[DELETION_TOMBSTONES_KEY] = mergeDeletionTombstones(
              readDeletionTombstones(values[DELETION_TOMBSTONES_KEY]),
              [
                {
                  entityIdHash,
                  entityKind: 'source_record',
                  opType: 'ai_revoked',
                  occurredAt,
                  schemaVersion: 1,
                },
              ],
            );
          }
          return next;
        },
      );
      entriesRef.current = saved;
      setEntries(saved);
      removeDiaryMirror(keys.entries);
      removeDiaryMirror(keys.backup);
    },
    [entriesRef, setEntries, userId],
  );

  const updateEntryRelatedIds = useCallback(
    async (entryId: string, relatedEntryIds: string[]) => {
      await persistEntries(updateRelatedEntryIds(entriesRef.current, entryId, relatedEntryIds));
    },
    [entriesRef, persistEntries],
  );

  return { changeAIVisibility, updateEntryRelatedIds };
};
