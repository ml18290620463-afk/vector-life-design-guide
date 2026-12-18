import { getMany } from 'idb-keyval';
import { canonical } from './vaultBackupNormalization';
import {
  legacyStore,
  legacyMedia,
  legacyMediaKeys,
  legacyMirrorKeys,
  legacyKeyNames,
  credentials,
  detectLegacy,
} from './spaceLegacy';
import { accountLocalStorage } from './accountScope';
import { rawVaultTransaction } from './vaultTransaction';
import { SecurityService } from './securityService';
import { DiaryStorageKeys as K } from './diaryStorage';
import { persistMigrationResult, scanLegacyDiaryData } from './diaryMigration';
import { AVATAR_MIGRATION_SNAPSHOT_KEY, AVATAR_MIGRATION_RESULT_KEY } from './avatarOntologyKey';
import {
  avatarMigrationCheckpointFrom,
  reencryptAvatarMigrationCheckpoint,
} from './avatarOntologyMigrationCheckpoint';
import { decodeEntries } from './readableEntries';
import { decryptMediaBytes, mediaBuffer } from './mediaBlobCrypto';
import { getMediaBlob, putMediaBlob } from './mediaBlobService';
import { activeSpace, checkSession } from './spaceSession';
import { verifySpaceCredential } from './spaceKeys';
import { directoryMatches } from './spaceDirectory';
import { openMediaDatabase, MEDIA_BLOB_STORE } from './mediaBlobDatabase';
import { get, del } from './accountIdb';
import { encodeBase64 } from './backupBase64';
import { exportVaultBackupFile, drillVaultBackupRestore, validateVaultBackup } from './vaultBackup';
import { openBackupFile, isEncryptedVaultBackup } from './vaultBackupFile';
import { validateBackupMedia } from './vaultBackupMedia';
import type { DiaryEntry } from '../types';

const owner = 'local-user';
export const legacyCheckpoint = 'vector-prior-copy-v1';
const changed = () => new Error('旧资料发生变动，请关闭其他页面后重新开始。');
export const digest = async (bytes: ArrayBuffer) =>
  encodeBase64(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));
const digestObject = (data: unknown) =>
  digest(new Uint8Array(new TextEncoder().encode(JSON.stringify(data))).buffer);

export async function verifyLegacy(input: string) {
  const { hash, salt } = await credentials();
  if (!hash) return;
  const ok = hash.startsWith('argon2id:')
    ? await (await import('./argon2idPassword')).verifyArgon2idPassword(input, hash)
    : await SecurityService.verifyPassword(input, salt, hash);
  if (!ok) throw new Error('原口令不正确，旧资料未改动。');
}

async function readSource() {
  const names = await legacyKeyNames();
  const stored = await getMany(names, legacyStore);
  const data: Record<string, unknown> = Object.fromEntries(names.map((key, i) => [key, stored[i]]));
  const mirrors = Object.fromEntries(
    legacyMirrorKeys().map((key) => [key, localStorage.getItem(key)!]),
  );
  const media: Record<string, string> = Object.create(null);
  for (const id of await legacyMediaKeys()) {
    const item = await legacyMedia(id);
    const raw = item.encryption?.ciphertext ?? item.data;
    if (!raw) throw new Error('旧媒体无法读取。');
    media[String(id)] = await digestObject([
      item.mimeType,
      item.createdAt,
      item.size,
      item.encryption?.iterations,
      item.encryption?.iv,
      item.encryption?.salt,
      await digest(await mediaBuffer(raw)),
    ]);
  }
  return { data, mirrors, media, fingerprint: await digestObject([data, mirrors, media]) };
}

async function transform(key: string, value: unknown, old: string, next: string) {
  if (
    value &&
    typeof value === 'object' &&
    'format' in value &&
    value.format === 'vector-private-v1'
  ) {
    if (!old || !('ciphertext' in value)) throw new Error('旧资料需要原口令。');
    return JSON.parse(await SecurityService.decrypt(String(value.ciphertext), old));
  }
  if (
    key.startsWith('past-supplement-draft:') &&
    value &&
    typeof value === 'object' &&
    'encrypted' in value &&
    value.encrypted &&
    'content' in value
  ) {
    return {
      ...value,
      content: await SecurityService.decrypt(String(value.content), old),
      encrypted: false,
    };
  }
  if (key === K.deviceKeypair && value && typeof value === 'object' && 'encryptedSecret' in value) {
    const secret = await SecurityService.decrypt(String(value.encryptedSecret), old);
    return { ...value, encryptedSecret: await SecurityService.encrypt(secret, next) };
  }
  if (
    Array.isArray(value) &&
    value.some(
      (row) =>
        row?.isEncrypted ||
        row?.supplements?.some?.((s: { isEncrypted?: boolean }) => s.isEncrypted),
    )
  ) {
    const result = await decodeEntries(value as DiaryEntry[], old);
    if (result.unreadableEntries.length) throw new Error('有旧记录无法解密。请保留旧资料。');
    return result.entries;
  }
  return value;
}

// An older mirror or fallback may contain a version no longer present in
// the current diary. A verified export of the latter is not permission
// to discard that independent copy, even after a user confirms cleanup.
function hasIndependentCopy({ data, mirrors }: Awaited<ReturnType<typeof readSource>>) {
  const readMirror = (key: string) => {
    const value = mirrors[key];
    if (value === undefined) return;
    try {
      return JSON.parse(value);
    } catch {
      return value;
    }
  };
  for (const key of Object.keys(mirrors)) {
    if (!Object.hasOwn(data, key)) continue;
    if (String(data[key]) === mirrors[key] && typeof data[key] !== 'object') continue;
    if (canonical(readMirror(key)) !== canonical(data[key])) return true;
  }
  const main = data[K.entries] ?? readMirror(K.entries);
  const extra = data[K.backup] ?? readMirror(K.backup);
  if (
    extra !== undefined &&
    canonical(extra) !== canonical(main) &&
    !(Array.isArray(extra) && !extra.length)
  )
    return true;
  const secondary = [...Object.keys(data), ...Object.keys(mirrors)].filter((key) =>
    /^vector_(data_|principles_|containers_|materials_default|selected_stars_default)|^past-supplement-draft:/.test(
      key,
    ),
  );
  return secondary.some((key) => {
    const value = data[key] ?? readMirror(key);
    return Array.isArray(value) ? value.length > 0 : Boolean(value);
  });
}

export async function stageLegacy(oldPassword: string, newPassword: string) {
  const session = activeSpace();
  if (!session) throw changed();
  await verifyLegacy(oldPassword);
  const source = await readSource();
  const { data, mirrors, media, fingerprint } = source;
  if (
    [
      'vector_vault_wipe_job_v1',
      'vector_source_deletion_journal_v1',
      'vector_backup_restore_job_v1',
    ].some((key) => data[key])
  )
    throw new Error('旧版有未完成的清理或恢复，请先在原版本完成操作。');
  const exclude = new Set<string>([
    K.passwordHash,
    K.passwordSalt,
    K.initializedFlag,
    K.semanticEmbeddings,
    'vector_pwd_hash_local-user',
    'vector_pwd_salt_local-user',
    'vector_recovery_hash',
  ]);
  const staged: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (!exclude.has(key)) staged[key] = await transform(key, value, oldPassword, session.secret);
  }
  if (data[AVATAR_MIGRATION_SNAPSHOT_KEY] || data[AVATAR_MIGRATION_RESULT_KEY]) {
    const checkpoint = await reencryptAvatarMigrationCheckpoint(
      avatarMigrationCheckpointFrom(data),
      oldPassword,
      session.secret,
      null,
    );
    staged[AVATAR_MIGRATION_SNAPSHOT_KEY] = checkpoint.snapshot;
    staged[AVATAR_MIGRATION_RESULT_KEY] = checkpoint.result;
  }
  for (const [key, raw] of Object.entries(mirrors)) {
    if (exclude.has(key) || (Object.hasOwn(staged, key) && !key.startsWith('vector.avatar.model.')))
      continue;
    if (raw.startsWith('[') || raw.startsWith('{')) {
      accountLocalStorage.setItem(
        key,
        JSON.stringify(await transform(key, JSON.parse(raw), oldPassword, session.secret)),
      );
    } else accountLocalStorage.setItem(key, raw);
  }
  if (
    staged[K.entries] === undefined &&
    mirrors[K.entries] === undefined &&
    (data[K.initializedFlag] || mirrors[K.initializedFlag])
  ) {
    const fallback =
      staged[K.backup] ??
      (mirrors[K.backup] ? JSON.parse(accountLocalStorage.getItem(K.backup) ?? 'null') : undefined);
    if (Array.isArray(fallback)) staged[K.entries] = fallback;
  }
  if (Object.keys(staged).length)
    await rawVaultTransaction(Object.keys(staged), (v) => Object.assign(v, staged));
  if (!data[K.initializedFlag] && !mirrors[K.initializedFlag]) {
    await persistMigrationResult(owner, await scanLegacyDiaryData(owner));
  }
  for (const id of Object.keys(media)) {
    const item = await legacyMedia(id);
    const raw = item.encryption ? await decryptMediaBytes(item.encryption, oldPassword) : item.data;
    if (!raw) throw new Error('媒体无法解密。');
    const bytes = await mediaBuffer(raw);
    await putMediaBlob(id, new Blob([bytes], { type: item.mimeType }));
    const copy = await getMediaBlob(id);
    if (!copy || (await digest(await copy.arrayBuffer())) !== (await digest(bytes)))
      throw new Error('媒体校验失败。');
  }
  const file = await exportVaultBackupFile('1.1.0', owner);
  if (!isEncryptedVaultBackup(file)) throw new Error('备份未加密，已停止。');
  const { value, sourcePassword } = await openBackupFile(file, newPassword);
  validateVaultBackup(value);
  validateBackupMedia(value);
  const drill = await drillVaultBackupRestore(value, 'replace', owner, sourcePassword);
  if (!drill.canRestore || value.entryCount !== drill.totalAfter)
    throw new Error('备份恢复预检未通过，旧资料未改动。');
  const blob = new Blob([JSON.stringify(file)], { type: 'application/json' });
  const fileHash = await digest(await blob.arrayBuffer());
  const count = value.entryCount;
  await rawVaultTransaction([legacyCheckpoint], (v) => {
    v[legacyCheckpoint] = { fingerprint, fileHash, count };
  });
  return { blob, fileHash, count, fingerprint };
}
export async function confirmStagedSpace(source?: string) {
  if (source ? (await readSource()).fingerprint !== source : (await detectLegacy()) !== 'empty')
    throw changed();
}

/** Explicit, separately authenticated cleanup only. Never clear an origin or delete a database. */
export async function removeVerifiedLegacyCopy(passphrase: string, backup: File) {
  const session = activeSpace();
  if (!session || !(await directoryMatches(session))) throw changed();
  await verifySpaceCredential(session.slots, passphrase);
  const receipt = await get<{ fingerprint: string; fileHash: string }>(legacyCheckpoint);
  if (!receipt || (await digest(await backup.arrayBuffer())) !== receipt.fileHash)
    throw new Error('请选择迁移时已核对的加密备份。');
  const source = await readSource();
  if (source.fingerprint !== receipt.fingerprint) throw changed();
  if (hasIndependentCopy(source))
    throw new Error('旧版含独立副本或未核对的草稿，已保留，请分别核对。');
  const { data, mirrors, media } = source;
  const oldKeys = Object.keys(data);
  const known = [...oldKeys, ...Object.keys(mirrors)];
  if (known.some((k) => !/^vector[._:]|^past-supplement-draft:/.test(k)))
    throw new Error('含无法确定归属的旧版字段，已保留副本，请单独核对。');
  const ids = Object.keys(media);
  // Require every legacy blob to be represented in the verified, portable backup.
  // The header can be older than the current password after a passphrase change.
  const file: unknown = JSON.parse(await backup.text());
  if (!isEncryptedVaultBackup(file) || file.space?.id !== session.slots.id) throw changed();
  const { decryptVaultBackupFile } = await import('./vaultBackupFile');
  const saved = await decryptVaultBackupFile(file, session.secret);
  validateVaultBackup(saved);
  if (ids.some((id) => !Object.hasOwn(saved.mediaBlobs?.items ?? {}, id)))
    throw new Error('备份未包含全部旧媒体，已保留副本。');
  await confirmStagedSpace(receipt.fingerprint);
  const verifyMirrors = () => {
    checkSession(session);
    if (Object.entries(mirrors).some(([key, v]) => localStorage.getItem(key) !== v))
      throw changed();
  };
  verifyMirrors();
  if (oldKeys.length)
    await legacyStore(
      'readwrite',
      (store) =>
        new Promise<void>((resolve, reject) => {
          const tx = store.transaction;
          tx.oncomplete = () => resolve();
          tx.onabort = () => reject(changed());
          for (const name of oldKeys) {
            const read = store.get(name);
            read.onsuccess = () => {
              try {
                verifyMirrors();
                if (JSON.stringify(read.result) !== JSON.stringify(data[name])) throw changed();
                store.delete(name);
              } catch {
                tx.abort();
              }
            };
          }
        }),
    );
  verifyMirrors();
  for (const name of Object.keys(mirrors)) localStorage.removeItem(name);
  if (ids.length) {
    const db = await openMediaDatabase('keyval-store-media-blobs');
    try {
      checkSession(session);
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(MEDIA_BLOB_STORE, 'readwrite');
        const store = tx.objectStore(MEDIA_BLOB_STORE);
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(changed());
        for (const id of ids) store.delete(id);
      });
    } finally {
      db.close();
    }
  }
  if ((await detectLegacy()) !== 'empty') throw changed();
  checkSession(session);
  await del(legacyCheckpoint);
}
