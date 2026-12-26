import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { clear, set, get } from 'idb-keyval';
import { useAppStore } from '../stores/appStore';
import { putMediaBlob, replaceAllMediaBlobRecords, listMediaBlobRecords } from './mediaBlobService';
import { stageBackupMediaRestore } from './vaultBackupMedia';
import { recoverBackupRestore } from './vaultBackupRecovery';
import { BACKUP_RESTORE_JOB } from './vaultTransaction';
import { MEDIA_UNDO_STORE } from './mediaBlobDatabase';

const snapshot = async () =>
  Object.fromEntries((await listMediaBlobRecords()).map((r) => [r.blobId, r.writeId]));
const stage = () =>
  stageBackupMediaRestore(
    new Map([
      ['replace', new Blob(['new'])],
      ['add', new Blob(['new'])],
    ]),
    'replace',
    () => {},
    undefined,
    undefined,
    true,
  );
beforeEach(async () => {
  await clear();
  localStorage.clear();
  useAppStore.setState({ masterPassword: null, isUnlocked: true });
  vi.stubGlobal('navigator', { locks: { request: (_: string, fn: () => Promise<void>) => fn() } });
  await replaceAllMediaBlobRecords([]);
  for (const key of ['replace', 'remove', 'concurrent']) await putMediaBlob(key, new Blob(['old']));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('restores only interrupted changes and preserves a later upload on repeated startup', async () => {
  const before = await snapshot();
  await stage();
  await putMediaBlob('concurrent', new Blob(['later']));
  const { concurrent } = await snapshot();
  expect(concurrent).not.toBe(before.concurrent);
  for (let i = 0; i < 2; i++) {
    await recoverBackupRestore();
    expect(await snapshot()).toEqual({ ...before, concurrent });
  }
});
it('keeps committed media even after clearing the vault marker', async () => {
  await stage();
  const after = await snapshot();
  expect(Object.keys(after)).toEqual(['add', 'replace']);
  await set(BACKUP_RESTORE_JOB, { caches: {}, mirrorKeys: [] });
  await recoverBackupRestore();
  expect(await get(BACKUP_RESTORE_JOB)).toBeUndefined();
  await recoverBackupRestore();
  expect(await snapshot()).toEqual(after);
});
it('aborts media changes if undo storage cannot be written', async () => {
  const before = await snapshot();
  const add = IDBObjectStore.prototype.add;
  vi.spyOn(IDBObjectStore.prototype, 'add').mockImplementation(function (
    this: IDBObjectStore,
    value,
    key,
  ) {
    const req = add.call(this, value, key);
    if (this.name === MEDIA_UNDO_STORE) req.onsuccess = () => this.transaction.abort();
    return req;
  });
  await expect(stage()).rejects.toBeDefined();
  expect(await snapshot()).toEqual(before);
});
