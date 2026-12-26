import { accountDatabaseName } from './accountScope';

export const MEDIA_DATABASE_VERSION = 2;
export const MEDIA_UNDO_STORE = 'restore_undo';
export const MEDIA_BLOB_STORE = 'media_blobs';
export const mediaDatabaseName = () => `${accountDatabaseName()}-media-blobs`;

/** Media has its own account-scoped database and never upgrades the vault. */
export function openMediaDatabase(name = mediaDatabaseName()): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, MEDIA_DATABASE_VERSION);
    let blocked = false;
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(MEDIA_UNDO_STORE)) db.createObjectStore(MEDIA_UNDO_STORE);
      if (!db.objectStoreNames.contains(MEDIA_BLOB_STORE)) {
        db.createObjectStore(MEDIA_BLOB_STORE, { keyPath: 'blobId' });
      }
    };
    request.onblocked = () => {
      blocked = true;
      reject(new Error('数据库升级被其他页面阻止，请关闭其他页面后重试'));
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) {
        db.close();
        return;
      }
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}
