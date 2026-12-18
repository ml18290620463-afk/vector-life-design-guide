import { accountLocalStorage } from './accountScope';
import { DiaryStorageKeys as K } from './diaryStorage';
import { deleteMediaBlobs } from './mediaBlobService';
import { PRIVATE_DRAFT_KEY } from './privateDraftKey';
import { storedArray } from './vaultLegacyRead';
import { vaultTransaction } from './vaultTransaction';

function materials(value: unknown, field: string): unknown[] {
  if (!value || typeof value !== 'object') throw new Error('素材引用无法读取');
  const list = (value as Record<string, unknown>)[field];
  if (list === undefined) return [];
  if (!Array.isArray(list)) throw new Error('素材引用无法读取');
  return list;
}

export function mediaIdsFromEntries(entries: unknown[]): Set<string> {
  return collect(entries.flatMap((entry) => materials(entry, 'nowMaterials')));
}

function collect(items: unknown[]): Set<string> {
  const ids = new Set<string>();
  for (const item of items) {
    if (!item || typeof item !== 'object') throw new Error('素材引用无法读取');
    const id = (item as Record<string, unknown>).blobId;
    if (id !== undefined && (typeof id !== 'string' || !id)) throw new Error('素材引用无法读取');
    if (typeof id === 'string') ids.add(id);
  }
  return ids;
}

/** Only remove candidates from deleted records after reading both surviving sources. */
export async function cleanupDeletedEntryMedia(candidates: Set<string>): Promise<void> {
  if (!candidates.size) return;
  const referenced = await vaultTransaction(
    [K.entries, PRIVATE_DRAFT_KEY],
    (values) => {
      const ids = mediaIdsFromEntries(storedArray<unknown>(values[K.entries], K.entries) ?? []);
      const snapshot = values[PRIVATE_DRAFT_KEY];
      if (
        snapshot !== undefined &&
        (!snapshot || typeof snapshot !== 'object' || !('draft' in snapshot))
      )
        throw new Error('草稿引用无法读取');
      const draft = (snapshot as { draft?: unknown } | undefined)?.draft;
      if (draft) for (const id of collect(materials(draft, 'materials'))) ids.add(id);
      const legacy = accountLocalStorage.getItem('now_draft');
      if (legacy) for (const id of collect(materials(JSON.parse(legacy), 'materials'))) ids.add(id);
      return ids;
    },
    true,
  );
  await deleteMediaBlobs([...candidates].filter((id) => !referenced.has(id)));
}
