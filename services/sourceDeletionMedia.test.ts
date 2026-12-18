import { beforeEach, expect, it } from 'vitest';
import { clear, set } from 'idb-keyval';
import { useAppStore } from '../stores/appStore';
import { DiaryStorageKeys as K } from './diaryStorage';
import { encryptMediaBytes } from './mediaBlobCrypto';
import { listMediaBlobRecords, replaceAllMediaBlobRecords } from './mediaBlobService';
import { PRIVATE_DRAFT_KEY } from './privateDraftKey';
import { deleteSourceEntries } from './sourceDeletion';

const entry = (id: string, blobId: string) => ({ id, content: id, nowMaterials: [{ blobId }] });
const ids = async () => (await listMediaBlobRecords()).map((record) => record.blobId).sort();

beforeEach(async () => {
  await clear();
  localStorage.clear();
  useAppStore.setState({ masterPassword: null, isUnlocked: true });
  const encryption = await encryptMediaBytes(new Uint8Array([1, 2, 3, 4, 5]).buffer, 'password');
  await replaceAllMediaBlobRecords(
    ['shared', 'draft', 'orphan', 'unrelated'].map((blobId) => ({
      blobId,
      mimeType: 'image/png',
      size: 5,
      createdAt: 1,
      encryption,
    })),
  );
});

it('retains media referenced by another entry or the draft and deletes only orphan candidates', async () => {
  await set(K.entries, [
    entry('first', 'shared'),
    entry('second', 'shared'),
    entry('third', 'draft'),
    entry('fourth', 'orphan'),
  ]);
  await set(PRIVATE_DRAFT_KEY, { revision: 1, draft: { materials: [{ blobId: 'draft' }] } });
  await deleteSourceEntries(['first', 'third', 'fourth'], false, false);
  expect(await ids()).toEqual(['draft', 'shared', 'unrelated']);
  await set(PRIVATE_DRAFT_KEY, { revision: 2, draft: null });
  await set(K.entries, [entry('second', 'shared'), entry('last', 'draft')]);
  await deleteSourceEntries(['second', 'last'], false, false);
  expect(await ids()).toEqual(['unrelated']);
});

it('preserves candidate media when remaining draft references cannot be read', async () => {
  await set(K.entries, [entry('first', 'orphan')]);
  await set(PRIVATE_DRAFT_KEY, { revision: 1, draft: { materials: 'invalid' } });
  await deleteSourceEntries(['first'], false, false);
  expect(await ids()).toContain('orphan');
});
