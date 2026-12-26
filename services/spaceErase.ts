import { createStore, get, del } from 'idb-keyval';
import {
  activeSpace,
  checkSession,
  legacyCheckpoint as prior,
  spaceDatabase,
  spacePrefix,
  type SpaceSession,
} from './spaceSession';
import { verifySpaceCredential } from './spaceKeys';
import { directoryMatches } from './spaceDirectory';
import { DiaryStorageKeys as K } from './diaryStorage';
import { MEDIA_BLOB_STORE, MEDIA_UNDO_STORE, openMediaDatabase } from './mediaBlobDatabase';

const eraseJob = 'vector-content-erase-v1';
export const eraseEvent = (id: string) => spaceDatabase(id) + '-erase';

// Keep the original passphrase slots and the receipt identifying an old,
// separately managed migration copy. No origin-wide storage clearing.
export async function resumeSpaceErase(session: SpaceSession) {
  const name = spaceDatabase(session.slots.id);
  const vault = createStore(name, 'keyval');
  const job = await get(eraseJob, vault);
  if (job === undefined) return;
  if (session.open('idb:' + eraseJob, job) !== true) throw new Error('无法核验清理状态。');
  const db = await openMediaDatabase(name + '-media-blobs');
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([MEDIA_BLOB_STORE, MEDIA_UNDO_STORE], 'readwrite');
      tx.objectStore(MEDIA_BLOB_STORE).clear();
      tx.objectStore(MEDIA_UNDO_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
  for (const storage of [localStorage, sessionStorage]) {
    for (const key of Object.keys(storage))
      if (key.startsWith(spacePrefix(session.slots.id))) storage.removeItem(key);
  }
  await del(eraseJob, vault);
}

export async function erasePrivateContent(password: string) {
  const session = activeSpace();
  if (!session) throw new Error('请先解锁。');
  await verifySpaceCredential(session.slots, password);
  if (!(await directoryMatches(session))) throw new Error('空间已变更，请重新解锁。');
  checkSession(session);
  const { withBackupLock } = await import('./folderBackup');
  return withBackupLock(session, async () => {
    checkSession(session);
    const id = session.slots.id;
    const vault = createStore(spaceDatabase(id), 'keyval');
    localStorage.setItem(eraseEvent(id), crypto.randomUUID());
    await vault(
      'readwrite',
      (store) =>
        new Promise<void>((resolve, reject) => {
          const tx = store.transaction;
          tx.oncomplete = () => resolve();
          tx.onabort = () => reject(tx.error ?? new Error('清理中断。'));
          const receipt = store.get(prior);
          receipt.onsuccess = () => {
            try {
              checkSession(session);
              store.clear();
              if (receipt.result !== undefined) store.put(receipt.result, prior);
              for (const [key, value] of Object.entries({
                [K.passwordHash]: session.hash,
                [K.passwordSalt]: session.salt,
                [K.initializedFlag]: true,
                [eraseJob]: true,
              }))
                store.put(session.seal('idb:' + key, value), key);
            } catch {
              tx.abort();
            }
          };
        }),
    );
    // If storage is interrupted after commit the next unlock completes cleanup
    // before any editor, draft or model settings are read.
    await resumeSpaceErase(session);
  });
}
