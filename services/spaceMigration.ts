import { getMany } from 'idb-keyval';
import { canonical } from './vaultBackupNormalization';
import {
  legacyStore,
  legacyMedia,
  legacyMediaKeys,
  legacyMirrorKeys,
  legacyKeyNames,
  sourceCredentials,
  detectLegacy,
} from './spaceLegacy';
import { SecurityService } from './securityService';
import { PRIVATE_DRAFT_KEY } from './privateDraftKey';
import { DiaryStorageKeys as K } from './diaryStorage';
import { mediaBuffer } from './mediaBlobCrypto';
import { activeSpace, checkSession, legacyCheckpoint, type LegacyReceipt } from './spaceSession';
import { verifySpaceCredential } from './spaceKeys';
import { directoryMatches } from './spaceDirectory';
import { openMediaDatabase, MEDIA_BLOB_STORE } from './mediaBlobDatabase';
import { get, del } from './accountIdb';
import { encodeBase64 } from './backupBase64';
import { importVaultBackup, drillVaultBackupRestore, validateVaultBackup } from './vaultBackup';
import {
  encryptVaultBackupFile,
  decryptVaultBackupFile,
  isEncryptedVaultBackup,
} from './vaultBackupFile';
import { validateBackupMedia } from './vaultBackupMedia';
import { coveredLegacyKeys, legacyOwner, legacySpaceBackup } from './legacySpaceBackup';

const changed = () => new Error('旧资料发生变动，请关闭其他页面后重新开始。');
export const digest = async (bytes: ArrayBuffer) =>
  encodeBase64(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));
const digestObject = (data: unknown) =>
  digest(new Uint8Array(new TextEncoder().encode(JSON.stringify(data))).buffer);

async function verifyLegacy(
  source: Awaited<ReturnType<typeof readSource>>,
  consent: LegacyConsent,
) {
  const { hash, salt } = sourceCredentials(source.data, source.mirrors);
  if (!hash) {
    if (consent.kind !== 'existing' || !consent.confirmed) throw new Error('请确认旧资料属于你。');
    return;
  }
  if (consent.kind !== 'protected') throw changed();
  const input = consent.password;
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
  if (
    (data.now_draft || mirrors.now_draft) &&
    (data[PRIVATE_DRAFT_KEY] || mirrors[PRIVATE_DRAFT_KEY])
  )
    return true;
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

export type LegacyConsent =
  | { kind: 'protected'; password: string }
  | { kind: 'existing'; confirmed: boolean };
export interface LegacyImport extends LegacyReceipt {
  blob: Blob;
}

async function requireCurrentSpace() {
  const session = activeSpace();
  if (!session || !(await directoryMatches(session)) || (await get(legacyCheckpoint)))
    throw changed();
  checkSession(session);
  return session;
}

// This operation is read-only. No new record, media blob or receipt exists before explicit merge.
export async function stageLegacy(consent: LegacyConsent): Promise<LegacyImport> {
  const session = await requireCurrentSpace();
  const source = await readSource();
  await verifyLegacy(source, consent);
  if (
    [
      'vector_vault_wipe_job_v1',
      'vector_source_deletion_journal_v1',
      'vector_backup_restore_job_v1',
    ].some((key) => source.data[key] || source.mirrors[key])
  )
    throw new Error('旧版有未完成的清理或恢复，请先在原版本完成操作。');
  checkSession(session);
  const backup = await legacySpaceBackup(
    source,
    consent.kind === 'protected' ? consent.password : '',
    session.secret,
  );
  checkSession(session);
  const file = await encryptVaultBackupFile(backup, session.secret, session.slots);
  const value = await decryptVaultBackupFile(file, session.secret);
  validateVaultBackup(value);
  validateBackupMedia(value);
  const drill = await drillVaultBackupRestore(value, 'merge', legacyOwner, session.secret);
  if (!drill.canRestore) throw new Error('新旧资料有冲突，未合并。请核对记录和草稿。');
  const blob = new Blob([JSON.stringify(file)], { type: 'application/json' });
  const fileHash = await digest(await blob.arrayBuffer());
  await confirmStagedSpace(source.fingerprint);
  if (!(await directoryMatches(session))) throw changed();
  checkSession(session);
  return { blob, fileHash, count: value.entryCount, fingerprint: source.fingerprint };
}

async function confirmStagedSpace(source: string) {
  if ((await readSource()).fingerprint !== source) throw changed();
}

export async function mergeLegacy(staged: LegacyImport, backup: File) {
  const session = await requireCurrentSpace();
  const { fileHash, count, fingerprint } = staged;
  if ((await digest(await backup.arrayBuffer())) !== fileHash)
    throw new Error('文件不匹配，请选择刚保存的加密备份。');
  const file: unknown = JSON.parse(await backup.text());
  if (!isEncryptedVaultBackup(file) || file.space?.id !== session.slots.id) throw changed();
  const value = await decryptVaultBackupFile(file, session.secret);
  validateVaultBackup(value);
  if (value.entryCount !== count) throw changed();
  await confirmStagedSpace(fingerprint);
  if (!(await directoryMatches(session))) throw changed();
  checkSession(session);
  return importVaultBackup(value, 'merge', legacyOwner, session.secret, false, {
    fingerprint,
    fileHash,
    count,
  });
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
  if (known.some((k) => !coveredLegacyKeys.has(k) || !/^vector[._:]/.test(k)))
    throw new Error('含无法确定归属的旧版字段，已保留副本，请单独核对。');
  const ids = Object.keys(media);
  // Require every legacy blob to be represented in the verified, portable backup.
  // The header can be older than the current password after a passphrase change.
  const file: unknown = JSON.parse(await backup.text());
  if (!isEncryptedVaultBackup(file) || file.space?.id !== session.slots.id) throw changed();
  const saved = await decryptVaultBackupFile(file, session.secret);
  validateVaultBackup(saved);
  validateBackupMedia(saved);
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
