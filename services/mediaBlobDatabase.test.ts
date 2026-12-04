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
