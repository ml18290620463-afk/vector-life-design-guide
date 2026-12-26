import {
  MEDIA_BLOB_STORE,
  MEDIA_UNDO_STORE,
  mediaDatabaseName,
  openMediaDatabase,
} from './mediaBlobDatabase';
import type { MediaBlobRecord } from './mediaBlobService';

// The lock spans both databases. Closing a tab releases it even when finally
// never runs. Without Web Locks keep the existing in-process rollback path.
export async function withRestoreLock<T>(work: (journal: boolean) => Promise<T>): Promise<T> {
  const locks = globalThis.navigator?.locks;
  if (!locks) return work(false);
  const name = mediaDatabaseName();
  return locks.request('vector:restore:' + name, async () => {
    if (mediaDatabaseName() !== name) throw new Error('私人空间已切换，请重新检查备份。');
    return work(true);
  });
}

// Must run under the restore lock before the vault's commit marker is cleared.
// Never overwrite a newer upload, including one reusing the same attachment ID.
export async function settleMediaRestore(committed: boolean) {
  const db = await openMediaDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([MEDIA_BLOB_STORE, MEDIA_UNDO_STORE], 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error('附件恢复未完成，请重新打开。'));
      const undo = tx.objectStore(MEDIA_UNDO_STORE);
      if (committed) {
        undo.clear();
        return;
      }
      const media = tx.objectStore(MEDIA_BLOB_STORE);
      const cursor = undo.openCursor();
      cursor.onsuccess = () => {
        const row = cursor.result;
        if (!row) return;
        const { previous, stagedId } = row.value as {
          previous?: MediaBlobRecord;
          stagedId?: string;
        };
        const read = media.get(row.key);
        read.onsuccess = () => {
          const current = read.result as MediaBlobRecord | undefined;
          if (stagedId ? current?.writeId === stagedId : !current) {
            if (previous) media.put(previous);
            else media.delete(row.key);
          }
          row.delete();
          row.continue();
        };
      };
    });
  } finally {
    db.close();
  }
}
