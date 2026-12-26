import {
  AVATAR_ONTOLOGY_KEY,
  AVATAR_MIGRATION_SNAPSHOT_KEY,
  AVATAR_MIGRATION_RESULT_KEY,
  AVATAR_REVIEW_INBOX_KEY,
} from './avatarOntologyKey';
import { PRIVATE_DRAFT_KEY, FUTURE_DRAFT_KEY } from './privateDraftKey';
import { checkSession, dataSession, protectedValue, readableValue } from './spaceSession';
import { accountStore } from './accountIdb';
import { accountChannelName, currentAccountId } from './accountScope';
import { DiaryStorageKeys as K, readDiaryString } from './diaryStorage';
import { SecurityService } from './securityService';
import { useAppStore } from '../stores/appStore';

// Same database/store as idb-keyval's default. A read/check/write is one transaction.

const remoteListeners = new Set<() => void>();
const listeners = new Set<() => void>();
// Refresh a stale view without announcing a write to other tabs.
export { notifyListeners as refreshLocalVault };
let channel: BroadcastChannel | undefined;
export function publishVaultChange() {
  notifyListeners();
  // Observers must never turn an already committed write into a reported failure.
  try {
    channel?.postMessage('committed');
  } catch (error) {
    console.error('Vault notification failed', error);
  }
}
function notifyListeners() {
  listeners.forEach((listener) => {
    try {
      listener();
    } catch (error) {
      console.error('Vault observer failed', error);
    }
  });
}
export function subscribeVault(listener: () => void, onRemote?: () => void) {
  if (!channel && typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel(accountChannelName());
    channel.onmessage = () => {
      remoteListeners.forEach((listener) => listener());
      notifyListeners();
    };
  }
  listeners.add(listener);
  if (onRemote) remoteListeners.add(onRemote);
  return () => {
    listeners.delete(listener);
    if (onRemote) remoteListeners.delete(onRemote);
  };
}

export async function rawVaultTransaction<T>(
  keys: string[],
  mutate: (values: Record<string, unknown>) => T,
  readonly = false,
  localDraftKey?: string,
): Promise<T> {
  const unique = [...new Set(keys)];
  if (!unique.length) throw new Error('事务必须指定存储键');
  if (localDraftKey && !unique.includes(localDraftKey)) throw new Error('草稿存储键无效');
  const session = dataSession();
  const result = await accountStore()(
    readonly ? 'readonly' : 'readwrite',
    (objectStore) =>
      new Promise<T>((resolve, reject) => {
        const tx = objectStore.transaction;
        const values: Record<string, unknown> = {};
        let output: T;
        let failure: unknown;
        tx.oncomplete = () => resolve(output);
        tx.onabort = () => reject(failure ?? tx.error ?? new Error('保存失败，请重试'));
        tx.onerror = () => {
          failure ??= tx.error;
        };
        let remaining = unique.length;
        for (const key of unique) {
          const request = objectStore.get(key);
          request.onsuccess = () => {
            try {
              checkSession(session);
              values[key] = readableValue(key, request.result, session);
              if (--remaining !== 0) return;
              output = mutate(values);
              if (!readonly)
                for (const name of localDraftKey ? [localDraftKey] : unique) {
                  if (values[name] === undefined) objectStore.delete(name);
                  else objectStore.put(protectedValue(name, values[name], session), name);
                }
            } catch (error) {
              failure = error;
              tx.abort();
            }
          };
        }
      }),
  );
  checkSession(session);
  // A draft compares its guards but writes only itself. Do not reload the
  // full timeline in every open tab while the author types.
  if (!readonly && !localDraftKey) publishVaultChange();
  return result;
}

export class VaultLockedError extends Error {
  constructor() {
    super('请先解锁资料库，再查看或编辑');
  }
}
export const BACKUP_RESTORE_JOB = 'vector_backup_restore_job_v1';
const privateKeys = [
  K.future,
  K.actions,
  PRIVATE_DRAFT_KEY,
  FUTURE_DRAFT_KEY,
  BACKUP_RESTORE_JOB,
  AVATAR_ONTOLOGY_KEY,
  AVATAR_REVIEW_INBOX_KEY,
] as string[];
type Envelope = { format: 'vector-private-v1'; ciphertext: string };
const encrypted = (value: unknown): value is Envelope =>
  !!value && typeof value === 'object' && 'format' in value && value.format === 'vector-private-v1';
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
export class VaultConflictError extends Error {
  constructor() {
    super('资料库同时发生了更新，请重试');
  }
}
const conflict = new VaultConflictError();

let sessionRevision = 0;

// Only session state is observed; the password is never persisted in this layer.
useAppStore.subscribe((next, previous) => {
  if (next.isUnlocked !== previous.isUnlocked || next.masterPassword !== previous.masterPassword) {
    sessionRevision++;
    notifyListeners();
  }
});

/** Crypto must run outside IDB transactions. Compare every input again at commit. */
async function privateTransaction<T>(
  keys: string[],
  mutate: (values: Record<string, unknown>) => T | Promise<T>,
  readonly: boolean,
  replacement?: {
    password: string | null;
    hash?: string;
    salt?: string;
    onlyIfUnprotected?: boolean;
  },
  beforeCommit?: () => void,
): Promise<{ output: T; encryptedKeys: string[] }> {
  const space = dataSession();
  if (space && replacement) throw new Error('请从私人空间设置更换口令');
  const all = [...new Set([...keys, K.passwordHash, K.passwordSalt])];
  for (let attempt = 0; attempt < 5; attempt++) {
    const startedSessionRevision = sessionRevision;
    const session = useAppStore.getState();
    const snapshot = await rawVaultTransaction(all, (v) => v, true);
    const hash = snapshot[K.passwordHash] ?? readDiaryString(K.passwordHash);
    const salt = snapshot[K.passwordSalt] ?? readDiaryString(K.passwordSalt) ?? '';
    const password = session.isUnlocked ? session.masterPassword : null;
    if (space && (!hash || password !== space.secret)) throw new VaultLockedError();
    if (
      hash &&
      (!password || !(await SecurityService.verifyPassword(password, String(salt), String(hash))))
    )
      throw new VaultLockedError();
    if (replacement && hash && replacement.onlyIfUnprotected)
      throw new Error('资料库保护状态已变化，请重新导入');
    const decoded = structuredClone(snapshot);
    for (const key of privateKeys.filter((k) => keys.includes(k))) {
      const value = snapshot[key];
      if (encrypted(value)) {
        if (!password) throw new VaultLockedError();
        decoded[key] = JSON.parse(await SecurityService.decrypt(value.ciphertext, password));
      }
    }
    const output = await mutate(decoded);
    const assertSession = () => {
      const current = useAppStore.getState();
      if (
        startedSessionRevision !== sessionRevision ||
        session.isUnlocked !== current.isUnlocked ||
        session.masterPassword !== current.masterPassword
      )
        throw new VaultLockedError();
    };
    assertSession();
    if (readonly) {
      // Async decryption/validation must not return a snapshot invalidated meanwhile.
      await rawVaultTransaction(
        all,
        (latest) => {
          assertSession();
          beforeCommit?.();
          if (all.some((key) => !same(snapshot[key], latest[key]))) throw conflict;
        },
        true,
      );
      return { output, encryptedKeys: keys.filter((key) => space || encrypted(snapshot[key])) };
    }
    const nextPassword = replacement ? replacement.password : hash ? password : null;
    for (const key of privateKeys.filter((k) => keys.includes(k))) {
      if (decoded[key] === undefined) continue;
      // Local spaces already seal the entire transaction, including the private domains.
      decoded[key] =
        nextPassword && !space
          ? {
              format: 'vector-private-v1',
              ciphertext: await SecurityService.encrypt(JSON.stringify(decoded[key]), nextPassword),
            }
          : decoded[key];
    }
    if (replacement) {
      decoded[K.passwordHash] = replacement.hash;
      decoded[K.passwordSalt] = replacement.salt;
    }
    try {
      await rawVaultTransaction(all, (latest) => {
        assertSession();
        beforeCommit?.();
        if (all.some((key) => !same(snapshot[key], latest[key]))) throw conflict;
        for (const key of all) latest[key] = decoded[key];
      });
      return { output, encryptedKeys: keys.filter((key) => space || encrypted(decoded[key])) };
    } catch (error) {
      if (error !== conflict) throw error;
    }
  }
  throw conflict;
}

/** Report the envelope of this exact read or committed write, never a later session setting. */
export async function privateKeyTransaction<T>(
  key: string,
  mutate: (values: Record<string, unknown>) => T,
  readonly = false,
  dependencies: string[] = [],
) {
  if (!privateKeys.includes(key)) throw new Error('Unknown private key');
  const { output, encryptedKeys } = await privateTransaction(
    [key, ...dependencies],
    mutate,
    readonly,
  );
  return { output, encrypted: encryptedKeys.includes(key) };
}

export function vaultTransaction<T>(
  keys: string[],
  mutate: (values: Record<string, unknown>) => T,
  readonly = false,
): Promise<T> {
  return keys.some((key) => privateKeys.includes(key))
    ? privateTransaction(keys, mutate, readonly).then(({ output }) => output)
    : rawVaultTransaction(keys, mutate, readonly);
}

/** Prepare crypto outside IDB, then atomically compare and commit all inputs. */
export function preparedVaultTransaction<T>(
  keys: string[],
  mutate: (values: Record<string, unknown>) => T | Promise<T>,
  readonly = false,
  protection?: { password: string; hash: string; salt: string; onlyIfUnprotected: true },
  beforeCommit?: () => void,
) {
  return privateTransaction(keys, mutate, readonly, protection, beforeCommit).then(
    ({ output }) => output,
  );
}

/** Rotate future/actions and credentials together; never require a second password. */
export async function changeFutureProtection(
  password: string | null,
  hash?: string,
  salt?: string,
) {
  return withReencryptedMedia(password, () => changeFutureProtectionMain(password, hash, salt));
}

async function withReencryptedMedia(password: string | null, commit: () => Promise<unknown>) {
  const { listMediaBlobRecords, replaceAllMediaBlobRecords } = await import('./mediaBlobService');
  const previousMedia = await listMediaBlobRecords();
  if (previousMedia.length) {
    const session = useAppStore.getState();
    const oldPassword = session.isUnlocked ? session.masterPassword : null;
    if (previousMedia.some((record) => record.encryption) && !oldPassword)
      throw new VaultLockedError();
    const { decryptMediaBytes, encryptMediaBytes, storedMediaBytes } =
      await import('./mediaBlobCrypto');
    const nextMedia = [];
    for (const record of previousMedia) {
      const bytes = record.encryption
        ? await decryptMediaBytes(record.encryption, oldPassword!)
        : record.data;
      if (!bytes) throw new Error('媒体数据损坏');
      const { encryption: _encryption, data: _data, ...metadata } = record;
      nextMedia.push(
        password
          ? { ...metadata, encryption: await encryptMediaBytes(bytes, password) }
          : { ...metadata, data: storedMediaBytes(bytes) },
      );
    }
    if (
      useAppStore.getState().isUnlocked !== session.isUnlocked ||
      useAppStore.getState().masterPassword !== session.masterPassword
    )
      throw new VaultLockedError();
    await replaceAllMediaBlobRecords(nextMedia);
  }
  try {
    await commit();
  } catch (error) {
    if (previousMedia.length) {
      try {
        await replaceAllMediaBlobRecords(previousMedia);
      } catch (rollbackError) {
        throw new AggregateError([error, rollbackError], '资料库改密失败且媒体回滚失败');
      }
    }
    throw error;
  }
}

function changeFutureProtectionMain(password: string | null, hash?: string, salt?: string) {
  const checkpointKeys = [AVATAR_MIGRATION_SNAPSHOT_KEY, AVATAR_MIGRATION_RESULT_KEY];
  return privateTransaction(
    [...privateKeys, ...checkpointKeys],
    async (values) => {
      const graph = values[AVATAR_ONTOLOGY_KEY] as
        | { migrationCheckpointRequired?: boolean }
        | undefined;
      if (
        !graph?.migrationCheckpointRequired &&
        checkpointKeys.every((key) => values[key] === undefined)
      )
        return;
      const sourcePassword = useAppStore.getState().masterPassword;
      if (!password || !sourcePassword) throw new Error('迁移归档需要密码保护，不能移除密码');
      const {
        avatarMigrationCheckpointFrom,
        decodeAvatarMigrationCheckpoint,
        reencryptAvatarMigrationCheckpoint,
      } = await import('./avatarOntologyMigrationCheckpoint');
      const checkpoint = avatarMigrationCheckpointFrom(values);
      await decodeAvatarMigrationCheckpoint(checkpoint, sourcePassword, currentAccountId());
      const next = await reencryptAvatarMigrationCheckpoint(
        checkpoint,
        sourcePassword,
        password,
        currentAccountId(),
      );
      values[AVATAR_MIGRATION_SNAPSHOT_KEY] = next.snapshot;
      values[AVATAR_MIGRATION_RESULT_KEY] = next.result;
    },
    false,
    { password, hash, salt },
  );
}

/** Commit first-run protection and the in-memory draft atomically. */
export function initializeVaultWithDraft(
  password: string,
  hash: string,
  salt: string,
  draft: import('../features/now/types/now').NowDraft,
) {
  return withReencryptedMedia(password, () =>
    privateTransaction(
      privateKeys,
      (values) => {
        const current = values[PRIVATE_DRAFT_KEY] as
          | { revision: number; draft: unknown }
          | undefined;
        if (current?.draft) throw new Error('Existing draft detected; initialization cancelled.');
        values[PRIVATE_DRAFT_KEY] = { revision: (current?.revision ?? 0) + 1, draft };
      },
      false,
      { password, hash, salt, onlyIfUnprotected: true },
    ),
  );
}

/** Apply an editor's delta to latest storage; never overwrite unrelated concurrent rows. */
export function commitArrayDelta<T extends { id: string }>(
  key: string,
  before: T[],
  after: T[],
  backupKey?: string,
  normalize?: (row: T) => unknown,
  validateUpdate?: (previous: T, next: T) => void,
) {
  return vaultTransaction(backupKey ? [key, backupKey] : [key], (values) => {
    const comparable = (row: T | undefined) =>
      JSON.stringify(row && normalize ? normalize(row) : row);
    const latest = (values[key] as T[] | undefined) ?? before;
    const original = new Map(before.map((row) => [row.id, row]));
    const next = new Map(after.map((row) => [row.id, row]));
    const changed = after.filter(
      (row) => JSON.stringify(row) !== JSON.stringify(original.get(row.id)),
    );
    const removed = new Set(before.filter((row) => !next.has(row.id)).map((row) => row.id));
    for (const row of [...changed, ...before.filter((row) => removed.has(row.id))]) {
      const current = latest.find((item) => item.id === row.id);
      const base = original.get(row.id);
      if (
        comparable(current) !== comparable(base) &&
        comparable(current) !== comparable(next.get(row.id))
      ) {
        throw new Error('内容已在其他页面更新，请刷新后重试');
      }
    }
    for (const row of changed) {
      const previous = latest.find((item) => item.id === row.id);
      if (previous) validateUpdate?.(previous, row);
    }
    const updates = new Map(changed.map((row) => [row.id, row]));
    const merged = latest
      .filter((row) => !removed.has(row.id))
      .map((row) => updates.get(row.id) ?? row);
    for (const row of changed) if (!latest.some((item) => item.id === row.id)) merged.unshift(row);
    values[key] = merged;
    if (backupKey) values[backupKey] = merged;
    return merged;
  });
}
