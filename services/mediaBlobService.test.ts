import { beforeEach, expect, it } from 'vitest';
import { clear, set } from 'idb-keyval';
import { useAppStore } from '../stores/appStore';
import { DiaryStorageKeys as K } from './diaryStorage';
import { SecurityService } from './securityService';
import { VaultLockedError } from './vaultTransaction';
import { deleteMediaBlobs, getMediaBlob, listMediaBlobRecords, putMediaBlob, replaceAllMediaBlobRecords } from './mediaBlobService';

const password = 'Media-test-password-123!';
beforeEach(async () => {
  await clear();
  localStorage.clear();
  await replaceAllMediaBlobRecords([]);
  const salt = 'media-test-salt';
  await set(K.passwordHash, await SecurityService.hashPassword(password, salt));
  await set(K.passwordSalt, salt);
  useAppStore.setState({ isUnlocked: true, masterPassword: password });
});

it('encrypts on disk and restores binary content and MIME type', async () => {
  const blob = new Blob(['private image bytes'], { type: 'image/png' });
  await putMediaBlob('image', blob);
  const [record] = await listMediaBlobRecords();
  expect(record.blobId).toBe('image');
  expect(record.size).toBe(blob.size);
  expect(new TextDecoder().decode(record.encryption.ciphertext)).not.toContain('private image bytes');
  const result = await getMediaBlob('image');
  expect(result?.type).toBe('image/png');
  expect(await result?.text()).toBe('private image bytes');
  expect(await getMediaBlob('missing')).toBeUndefined();
});

it('rejects reads and writes when locked, missing or invalid session credentials', async () => {
  await putMediaBlob('image', new Blob(['secret']));
  for (const state of [
    { isUnlocked: false, masterPassword: password },
    { isUnlocked: true, masterPassword: null },
    { isUnlocked: true, masterPassword: 'wrong' },
  ]) {
    useAppStore.setState(state);
    await expect(getMediaBlob('image')).rejects.toBeInstanceOf(VaultLockedError);
    await expect(putMediaBlob('other', new Blob(['x']))).rejects.toBeInstanceOf(VaultLockedError);
  }
  expect(await listMediaBlobRecords()).toHaveLength(1);
});

it('deletes selected records and atomically replaces the entire record set', async () => {
  await putMediaBlob('one', new Blob(['one']));
  await putMediaBlob('two', new Blob(['two']));
  const records = await listMediaBlobRecords();
  await deleteMediaBlobs(['one']);
  expect((await listMediaBlobRecords()).map((record) => record.blobId)).toEqual(['two']);
  await replaceAllMediaBlobRecords([records[0]]);
  expect((await listMediaBlobRecords()).map((record) => record.blobId)).toEqual(['one']);
  expect(await (await getMediaBlob('one'))?.text()).toBe('one');
});
