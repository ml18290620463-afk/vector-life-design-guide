import { expect, it } from 'vitest';
import { createStore, get, set } from 'idb-keyval';
import { MEDIA_BLOB_STORE, MEDIA_DATABASE_VERSION, openMediaDatabase } from './mediaBlobDatabase';

it('opens an independent media database while the main database remains connected', async () => {
  const name = `media-coexist-${crypto.randomUUID()}`;
  const mainStore = createStore(name, 'keyval');
  await set('existing', { preserved: true }, mainStore);
  const db = await openMediaDatabase(`${name}-media`);
  expect(db.version).toBe(MEDIA_DATABASE_VERSION);
  expect(db.objectStoreNames.contains(MEDIA_BLOB_STORE)).toBe(true);
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(MEDIA_BLOB_STORE, 'readwrite');
    tx.objectStore(MEDIA_BLOB_STORE).put({ blobId: 'one', value: 'media' });
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
  db.close();
  const reopened = await openMediaDatabase(`${name}-media`);
  const record = await new Promise<unknown>((resolve, reject) => {
    const request = reopened.transaction(MEDIA_BLOB_STORE).objectStore(MEDIA_BLOB_STORE).get('one');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  expect(record).toEqual({ blobId: 'one', value: 'media' });
  expect(await get('existing', mainStore)).toEqual({ preserved: true });
  reopened.close();
});

it('keeps version one attachments during upgrade', async () => {
  const name = 'legacy-' + crypto.randomUUID();
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () =>
      req.result
        .createObjectStore(MEDIA_BLOB_STORE, { keyPath: 'blobId' })
        .put({ blobId: 'existing', size: 123 });
    req.onsuccess = () => {
      req.result.close();
      resolve();
    };
    req.onerror = () => reject(req.error);
  });
  const db = await openMediaDatabase(name);
  try {
    expect(db.objectStoreNames.contains('restore_undo')).toBe(true);
    const value = await new Promise((resolve, reject) => {
      const read = db.transaction(MEDIA_BLOB_STORE).objectStore(MEDIA_BLOB_STORE).get('existing');
      read.onsuccess = () => resolve(read.result);
      read.onerror = () => reject(read.error);
    });
    expect(value).toEqual({ blobId: 'existing', size: 123 });
  } finally {
    db.close();
  }
});
