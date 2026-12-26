import { clear, createStore, get, getMany, setMany, update } from 'idb-keyval';
import {
  activeSpace,
  beginSpace,
  spacePrefix,
  endSpace,
  spaceDatabase,
  type SpaceSession,
  type SpaceSlots,
} from './spaceSession';
import { openMediaDatabase, MEDIA_BLOB_STORE, MEDIA_UNDO_STORE } from './mediaBlobDatabase';
import { DiaryStorageKeys as K } from './diaryStorage';
import { createSpaceSlots, rotateSpaceSlots, unlockSpaceKeys, validateSlots } from './spaceKeys';

const directory = createStore('vector-private-directory', 'keyval');
const pointer = 'active';
const changed = () => new Error('另一页面已更新私人空间，请重新打开。');
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export async function readDirectory() {
  const slots = await get<SpaceSlots>(pointer, directory);
  if (slots !== undefined) validateSlots(slots);
  return slots;
}
export async function directoryMatches(session: SpaceSession) {
  return same(session.slots, await readDirectory());
}
// Only this page's unpublished, randomly allocated staging areas can be discarded.
const pending = new WeakSet<SpaceSession>();
async function discard(session: SpaceSession) {
  if (!pending.delete(session)) return;
  const id = session.slots.id;
  if ((await readDirectory())?.id === id) return;
  const name = spaceDatabase(id);
  await clear(createStore(name, 'keyval'));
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
    for (const k of Object.keys(storage)) if (k.startsWith(spacePrefix(id))) storage.removeItem(k);
  }
}
export function cancelStaging(session: SpaceSession) {
  if (activeSpace() === session) endSpace();
  void discard(session).catch(() => {
    /* No published reference or key remains for abandoned ciphertext. */
  });
}
async function publish(previous: SpaceSlots | undefined, next: SpaceSlots) {
  // The only switch to the new vault. A concurrent first-run or reset cannot win twice.
  await update<SpaceSlots>(
    pointer,
    (current) => {
      if (!same(previous, current)) throw changed();
      return next;
    },
    directory,
  );
}
export async function verifySpaceDatabase(session: SpaceSession) {
  const store = createStore(spaceDatabase(session.slots.id), 'keyval');
  const [hash, salt] = await getMany([K.passwordHash, K.passwordSalt], store);
  if (
    session.open('idb:' + K.passwordHash, hash) !== session.hash ||
    session.open('idb:' + K.passwordSalt, salt) !== session.salt
  )
    throw new Error('资料库无法核验，已停止写入。请保留本机资料。');
}
export async function openSpace(slots: SpaceSlots, passphrase: string) {
  const session = await unlockSpaceKeys(slots, passphrase);
  try {
    await verifySpaceDatabase(session);
    if (!same(slots, await readDirectory())) throw changed();
    await (await import('./spaceErase')).resumeSpaceErase(session);
    beginSpace(session);
    return session;
  } catch (error) {
    session.destroy();
    throw error;
  }
}
export async function changeSpacePassphrase(
  slots: SpaceSlots,
  input: string,
  method: 'passphrase' | 'recovery',
  passphrase: string,
  recovery: string,
) {
  const next = await rotateSpaceSlots(slots, input, method, passphrase, recovery);
  const session = await unlockSpaceKeys(next, passphrase);
  try {
    const other = await unlockSpaceKeys(next, recovery, 'recovery');
    try {
      if (other.secret !== session.secret) throw changed();
    } finally {
      other.destroy();
    }
    await verifySpaceDatabase(session);
    if (method === 'passphrase') {
      const unlocked = activeSpace();
      if (!unlocked || unlocked.secret !== session.secret) throw changed();
      await (await import('./folderBackup')).beforeRisk();
      if (activeSpace() !== unlocked) throw changed();
    }
    await publish(slots, next);
  } finally {
    session.destroy();
  }
  return next;
}
export async function prepareSpace(passphrase: string, recovery: string) {
  if (await readDirectory()) throw changed();
  const slots = await createSpaceSlots(passphrase, recovery);
  const session = await unlockSpaceKeys(slots, passphrase);
  try {
    const test = await unlockSpaceKeys(slots, recovery, 'recovery');
    try {
      if (session.secret !== test.secret) throw new Error('恢复密钥验证失败。');
    } finally {
      test.destroy();
    }
    pending.add(session);
    const store = createStore(spaceDatabase(slots.id), 'keyval');
    await setMany(
      [
        [K.passwordHash, session.hash],
        [K.passwordSalt, session.salt],
        [K.initializedFlag, true],
      ].map(([key, value]) => [String(key), session.seal('idb:' + key, value)]),
      store,
    );
    await verifySpaceDatabase(session);
    beginSpace(session);
    return session;
  } catch (error) {
    session.destroy();
    void discard(session).catch(() => undefined);
    throw error;
  }
}
export async function activateSpace(session: SpaceSession) {
  if (activeSpace() !== session || !pending.has(session)) throw changed();
  await verifySpaceDatabase(session);
  if (activeSpace() !== session || !pending.delete(session)) throw changed();
  try {
    await publish(undefined, session.slots);
  } catch (error) {
    pending.add(session);
    cancelStaging(session);
    throw error;
  }
}
