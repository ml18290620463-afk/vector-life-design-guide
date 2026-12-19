import type { DiaryEntry } from '../types';
import { DiaryStorageKeys as K } from './diaryStorage';
import {
  DELETION_TOMBSTONES_KEY,
  hashDeletedId,
  readDeletionTombstones,
} from './deletionTombstone';
import { supplementDraftKey } from './privateDraftKey';
import { checkSession, dataSession } from './spaceSession';
import { rawVaultTransaction } from './vaultTransaction';

export type SupplementDraft = { content: string; encrypted?: boolean; supplementId?: string };
export class SupplementSourceDeleted extends Error {}
class CheckRestoredSource extends Error {}
class DraftChanged extends Error {}

/** Compare the actual stored draft, including its ciphertext, in the write transaction.
 * Neither a stale discard nor a successful append may erase a second tab's writing. */
export async function replaceSupplementDraft(
  entryId: string,
  expected: SupplementDraft | undefined,
  next?: SupplementDraft,
) {
  const key = supplementDraftKey(entryId);
  const session = dataSession();
  const hash = next && (await hashDeletedId(entryId));
  const write = (includeEntries: boolean) => {
    checkSession(session);
    const keys = next ? [key, DELETION_TOMBSTONES_KEY] : [key];
    if (includeEntries) keys.push(K.entries);
    return rawVaultTransaction(
      keys,
      (v) => {
        if (
          hash &&
          readDeletionTombstones(v[DELETION_TOMBSTONES_KEY]).some(
            (row) => row.entityIdHash === hash && row.opType === 'deleted',
          )
        ) {
          // A deliberate backup restore can bring a deleted entry back. Only
          // read the full diary in this exceptional case, never on every keypress.
          if (!includeEntries) throw new CheckRestoredSource();
          if (!(v[K.entries] as DiaryEntry[] | undefined)?.some((entry) => entry.id === entryId))
            throw new SupplementSourceDeleted();
        }
        if (JSON.stringify(v[key]) !== JSON.stringify(expected)) throw new DraftChanged();
        v[key] = next;
      },
      false,
      key,
    );
  };
  try {
    await write(false).catch((reason) => {
      if (reason instanceof CheckRestoredSource) return write(true);
      throw reason;
    });
    return true;
  } catch (reason) {
    if (reason instanceof DraftChanged) return false;
    throw reason;
  }
}
