import type { ActionItem, Container, DiaryEntry, Principle } from '../types';
import { DiaryStorageKeys as K } from './diaryStorage';
import {
  collectLegacyValue,
  dedupeMigrationResult,
  getLegacyStorageKeys,
  mergeMigrationEntries,
  mergeMigrationPrinciples,
  mergeMigrationContainers,
  type DiaryMigrationResult,
} from './diaryMigration';
import { SecurityService } from './securityService';
import { decodeEntries } from './readableEntries';
import { AVATAR_V1_KEYS, normalizeAvatarBackupPayload } from './avatarOntologyMigration';
import {
  AVATAR_MIGRATION_SNAPSHOT_KEY,
  AVATAR_MIGRATION_RESULT_KEY,
  AVATAR_ONTOLOGY_KEY,
} from './avatarOntologyKey';
import {
  avatarMigrationCheckpointFrom,
  reencryptAvatarMigrationCheckpoint,
} from './avatarOntologyMigrationCheckpoint';
import { DELETION_TOMBSTONES_KEY, readDeletionTombstones } from './deletionTombstone';
import { FUTURE_DRAFT_KEY, PRIVATE_DRAFT_KEY } from './privateDraftKey';
import { type DraftSnapshot, normalizeNowDraft } from './nowDraftRepository';
import { type FutureDraftSnapshot, normalizeFutureDrafts } from './futureDraftRepository';
import { stateFrom } from './futureRepository';
import { materialRows } from './vaultBackupNormalization';
import { cacheKeys, domainsFor, validateVaultBackup } from './vaultBackupValidation';
import { attachBackupMedia } from './vaultBackupMedia';
import type { VaultBackup } from './vaultBackupTypes';
import { legacyMedia } from './spaceLegacy';
import { decryptMediaBytes, mediaBuffer } from './mediaBlobCrypto';

export const legacyOwner = 'local-user';
const domains = domainsFor(legacyOwner);
const fallback = domainsFor();
const archiveKeys = [AVATAR_MIGRATION_SNAPSHOT_KEY, AVATAR_MIGRATION_RESULT_KEY];
const avatarCaches = Object.values(AVATAR_V1_KEYS);
const oldKeys = getLegacyStorageKeys(legacyOwner).filter((key) => !key.startsWith('vector_pwd_'));
const supported = new Set([
  ...Object.values(domains),
  ...Object.values(fallback),
  ...oldKeys,
  ...cacheKeys,
  ...avatarCaches,
  K.future,
  K.backup,
  AVATAR_ONTOLOGY_KEY,
  ...archiveKeys,
  PRIVATE_DRAFT_KEY,
  FUTURE_DRAFT_KEY,
  'now_draft',
  DELETION_TOMBSTONES_KEY,
]);

// A local device key, model credential, pending input or an unrecognized domain must never
// be removed on the strength of a portable journal backup.
export const coveredLegacyKeys = new Set([
  ...supported,
  K.passwordHash,
  K.passwordSalt,
  K.initializedFlag,
  K.semanticEmbeddings,
  'vector_pwd_hash_local-user',
  'vector_pwd_salt_local-user',
]);

function readMirror(raw: string) {
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error('旧资料格式无效，原件已保留。');
  }
}

async function plainValue(value: unknown, password: string) {
  if (
    value &&
    typeof value === 'object' &&
    'format' in value &&
    value.format === 'vector-private-v1'
  ) {
    if (!password || !('ciphertext' in value)) throw new Error('旧资料需要原口令。');
    value = JSON.parse(await SecurityService.decrypt(String(value.ciphertext), password));
  }
  if (
    Array.isArray(value) &&
    value.some(
      (row) =>
        row?.isEncrypted ||
        row?.supplements?.some?.((item: { isEncrypted?: boolean }) => item?.isEncrypted),
    )
  ) {
    const decoded = await decodeEntries(value as DiaryEntry[], password);
    if (decoded.unreadableEntries.length) throw new Error('有旧记录无法解密。请保留旧资料。');
    return decoded.entries;
  }
  return value;
}

function array(value: unknown) {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error('旧资料格式无效，原件已保留。');
  return value;
}

// Build a portable snapshot without writing into (or falling back to) the open space.
// The normal backup merge will check conflicts, deletion marks, media IDs and drafts.
export async function legacySpaceBackup(
  source: { data: Record<string, unknown>; mirrors: Record<string, string> },
  password: string,
  secret: string,
) {
  const values: Record<string, unknown> = {};
  for (const key of supported) {
    const raw =
      source.data[key] !== undefined
        ? source.data[key]
        : source.mirrors[key] !== undefined
          ? readMirror(source.mirrors[key])
          : undefined;
    if (raw !== undefined) values[key] = await plainValue(raw, password);
  }
  if (!Object.keys(values).length) throw new Error('没有可合并的记录，旧资料已保留。');
  const data = Object.fromEntries(
    Object.entries(domains).map(([name, key]) => [
      name,
      array(values[key] ?? values[fallback[name as keyof typeof domains]]),
    ]),
  ) as VaultBackup['vault']['data'];
  if (values[K.entries] === undefined) data.entries = array(values[K.backup]);
  if (!source.data[K.initializedFlag] && !source.mirrors[K.initializedFlag]) {
    const legacy: DiaryMigrationResult = {
      entries: [],
      principles: [],
      containers: [],
      passwordHash: null,
      passwordSalt: null,
    };
    for (const key of new Set(oldKeys)) collectLegacyValue(key, values[key], legacy);
    const result = dedupeMigrationResult(legacy);
    data.entries = mergeMigrationEntries(result.entries, data.entries as DiaryEntry[]);
    data.principles = mergeMigrationPrinciples(result.principles, data.principles as Principle[]);
    data.containers = mergeMigrationContainers(result.containers, data.containers as Container[]);
  }
  data.materials = materialRows(data.materials);
  const caches = Object.fromEntries(
    [...cacheKeys, ...avatarCaches.filter((key) => values[key] !== undefined)].map((key) => [
      key,
      array(values[key]),
    ]),
  );
  const migrationCheckpoint = archiveKeys.some((key) => values[key] !== undefined)
    ? await reencryptAvatarMigrationCheckpoint(
        avatarMigrationCheckpointFrom(values),
        password,
        secret,
        null,
      )
    : undefined;
  const avatar = await normalizeAvatarBackupPayload(
    {
      caches,
      migrationCheckpoint,
      ontology: values[AVATAR_ONTOLOGY_KEY] as VaultBackup['vault']['ontology'],
    },
    secret,
  );
  const now = values[PRIVATE_DRAFT_KEY] as DraftSnapshot | undefined;
  const future = values[FUTURE_DRAFT_KEY] as FutureDraftSnapshot | undefined;
  if (
    (now && (!Number.isInteger(now.revision) || !Object.hasOwn(now, 'draft'))) ||
    (future && (!Number.isInteger(future.revision) || !future.drafts))
  )
    throw new Error('旧版草稿无法核对，原件已保留。');
  const draft = now ? now.draft : values.now_draft;
  const backup: VaultBackup = {
    type: 'vector-vault-backup',
    schemaVersion: 3,
    version: '1.1.0',
    exportedAt: new Date().toISOString(),
    entryCount: data.entries.length,
    entries: data.entries as DiaryEntry[],
    vault: {
      data,
      ...avatar,
      future: stateFrom(values[K.future], data.actions as ActionItem[]),
      deletionTombstones: readDeletionTombstones(values[DELETION_TOMBSTONES_KEY]),
      draft: draft ? normalizeNowDraft(draft) : null,
      futureDrafts: normalizeFutureDrafts(future?.drafts),
    },
  };
  validateVaultBackup(backup);
  await attachBackupMedia(backup, async (id) => {
    const item = await legacyMedia(id);
    const raw = item.encryption ? await decryptMediaBytes(item.encryption, password) : item.data;
    if (!raw) throw new Error('旧媒体无法读取，原件已保留。');
    return new Blob([await mediaBuffer(raw)], { type: item.mimeType });
  });
  return backup;
}
