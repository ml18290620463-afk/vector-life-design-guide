import { checkMediaCapacity } from './storageHealth';
import { useAppStore } from '../stores/appStore';
import { dataSession, checkSession } from './spaceSession';
import { currentAccountId } from './accountScope';
import { DiaryStorageKeys as K, readDiaryString } from './diaryStorage';
import {
  decryptMediaBytes,
  encryptMediaBytes,
  storedMediaBytes,
  type EncryptedMediaBytes,
} from './mediaBlobCrypto';
import { MEDIA_BLOB_STORE, openMediaDatabase } from './mediaBlobDatabase';
import { SecurityService } from './securityService';
import { rawVaultTransaction, VaultLockedError } from './vaultTransaction';

export interface MediaBlobRecord {
  blobId: string;
  mimeType: string;
  size: number;
  createdAt: number;
  encryption?: EncryptedMediaBytes;
  data?: ArrayBuffer | Blob;
}

let sessionRevision = 0;
useAppStore.subscribe((next, previous) => {
  if (next.isUnlocked !== previous.isUnlocked || next.masterPassword !== previous.masterPassword)
    sessionRevision++;
});

async function session() {
  const space = dataSession();
  const state = useAppStore.getState();
  const revision = sessionRevision;
  const account = currentAccountId();
  const password = state.isUnlocked ? state.masterPassword : null;
  const keys = [K.passwordHash, K.passwordSalt];
  const snapshot = await rawVaultTransaction(keys, (values) => values, true);
  const hash = snapshot[K.passwordHash] ?? readDiaryString(K.passwordHash);
  const salt = snapshot[K.passwordSalt] ?? readDiaryString(K.passwordSalt) ?? '';
  if (space && (!hash || hash !== space.hash || salt !== space.salt || password !== space.secret))
    throw new VaultLockedError();
  const assertSession = () => {
    checkSession(space);
    const current = useAppStore.getState();
    if (
      revision !== sessionRevision ||
      current.isUnlocked !== state.isUnlocked ||
      current.masterPassword !== state.masterPassword ||
      currentAccountId() !== account
    )
      throw new VaultLockedError();
  };
  if (
    hash &&
    (!password || !(await SecurityService.verifyPassword(password, String(salt), String(hash))))
  )
    throw new VaultLockedError();
  assertSession();
  return { password: hash ? password : null, assertSession };
}

async function transact<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore, setResult: (value: T) => void) => void,
): Promise<T> {
  const db = await openMediaDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(MEDIA_BLOB_STORE, mode);
      let result: T;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error ?? new Error('媒体存储事务失败'));
      // The request error bubbles before tx.error is populated on abort.
      tx.onerror = (event) =>
        reject((event.target as IDBRequest).error ?? tx.error ?? new Error('媒体存储事务失败'));
      try {
        action(tx.objectStore(MEDIA_BLOB_STORE), (value) => {
          result = value;
        });
      } catch (error) {
        tx.abort();
        reject(error);
      }
    });
  } finally {
    db.close();
  }
}

export function mediaBinding(
  record: Omit<MediaBlobRecord, 'encryption' | 'data'>,
  spaceId = dataSession()?.slots.id,
) {
  if (!spaceId) return;
  const { blobId, mimeType, size, createdAt } = record;
  return new Uint8Array(
    new TextEncoder().encode(
      JSON.stringify(['vector-media-v1', spaceId, blobId, mimeType, size, createdAt]),
    ),
  );
}

async function prepareMediaRecord(
  blobId: string,
  blob: Blob,
  password?: string | null,
): Promise<MediaBlobRecord> {
  const space = dataSession();
  if (space && (!password || password !== space.secret)) throw new VaultLockedError();
  const meta = { blobId, mimeType: blob.type, size: blob.size, createdAt: Date.now() };
  return {
    ...meta,
    ...(password
      ? { encryption: await encryptMediaBytes(blob, password, mediaBinding(meta)) }
      : { data: storedMediaBytes(await blob.arrayBuffer()) }),
  };
}

export async function putMediaBlob(blobId: string, blob: Blob): Promise<void> {
  const active = await session();
  await checkMediaCapacity(blob.size);
  active.assertSession();
  const record = await prepareMediaRecord(blobId, blob, active.password);
  active.assertSession();
  await transact<void>('readwrite', (store) => {
    active.assertSession();
    store.put(record);
  });
}

export async function readMediaRecord(blobId: string) {
  const record = await transact<MediaBlobRecord | undefined>('readonly', (store, done) => {
    const request = store.get(blobId);
    request.onsuccess = () => done(request.result as MediaBlobRecord | undefined);
  });
  return record;
}
export async function getMediaBlob(blobId: string): Promise<Blob | undefined> {
  const active = await session();
  const record = await readMediaRecord(blobId);
  active.assertSession();
  if (!record) return undefined;
  if (dataSession() && (!record.encryption || record.data || record.blobId !== blobId))
    throw new Error('媒体保护信息无效');
  if (record.encryption && !active.password) throw new VaultLockedError();
  const bytes = record.encryption
    ? await decryptMediaBytes(record.encryption, active.password!, mediaBinding(record))
    : record.data;
  if (!bytes) throw new Error('媒体数据损坏');
  active.assertSession();
  return bytes instanceof Blob
    ? bytes.slice(0, bytes.size, record.mimeType)
    : new Blob([bytes], { type: record.mimeType });
}

export async function deleteMediaBlobs(blobIds: string[]): Promise<void> {
  if (!blobIds.length) return;
  await transact<void>('readwrite', (store) => {
    for (const id of blobIds) store.delete(id);
  });
}

export async function listMediaBlobRecords(): Promise<MediaBlobRecord[]> {
  return transact<MediaBlobRecord[]>('readonly', (store, done) => {
    const request = store.getAll();
    request.onsuccess = () => done(request.result as MediaBlobRecord[]);
  });
}

export async function replaceAllMediaBlobRecords(records: MediaBlobRecord[]): Promise<void> {
  await transact<void>('readwrite', (store) => {
    if (dataSession() && records.some((record) => !record.encryption || record.data))
      throw new Error('媒体必须加密');
    store.clear();
    for (const record of records) store.put(record);
  });
}

/** Prepare encrypted records outside IndexedDB transactions for a backup restore. */
export async function prepareRestoredMediaBlobs(
  blobs: Map<string, Blob>,
  newVaultPassword?: string,
): Promise<MediaBlobRecord[]> {
  if (!blobs.size) return [];
  const active = newVaultPassword ? undefined : await session();
  const password = newVaultPassword ?? active!.password;
  const records: MediaBlobRecord[] = [];
  for (const [blobId, blob] of blobs) {
    records.push(await prepareMediaRecord(blobId, blob, password));
    active?.assertSession();
  }
  active?.assertSession();
  return records;
}
