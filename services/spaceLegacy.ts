import { createStore, getMany, keys } from 'idb-keyval';
import { DiaryStorageKeys as K, getDiaryStorageKeys, DIARY_LEGACY_KEYS } from './diaryStorage';
import { AVATAR_V1_KEYS } from './avatarLegacyTypes';
import {
  AVATAR_ONTOLOGY_KEY,
  AVATAR_MIGRATION_SNAPSHOT_KEY,
  AVATAR_MIGRATION_RESULT_KEY,
  AVATAR_REVIEW_INBOX_KEY,
} from './avatarOntologyKey';
import { FUTURE_DRAFT_KEY, PRIVATE_DRAFT_KEY } from './privateDraftKey';
import { openMediaDatabase, MEDIA_BLOB_STORE } from './mediaBlobDatabase';
import type { MediaBlobRecord } from './mediaBlobService';

export const legacyStore = createStore('keyval-store', 'keyval');
const domainKeys = new Set<string>([
  ...Object.values(getDiaryStorageKeys('local-user')),
  ...Object.values(getDiaryStorageKeys(undefined)),
  ...DIARY_LEGACY_KEYS,
  ...Object.values(AVATAR_V1_KEYS),
  AVATAR_ONTOLOGY_KEY,
  AVATAR_MIGRATION_SNAPSHOT_KEY,
  AVATAR_MIGRATION_RESULT_KEY,
  AVATAR_REVIEW_INBOX_KEY,
  FUTURE_DRAFT_KEY,
  PRIVATE_DRAFT_KEY,
  'vector_principles_local-user',
  'vector_containers_local-user',
  'vector_pwd_hash_local-user',
  'vector_pwd_salt_local-user',
  'vector_deletion_tombstones_v1',
  'vector:past:processing:v1',
  'vector_custom_identity',
  'vector_vault_wipe_job_v1',
  'vector_source_deletion_journal_v1',
  'vector_backup_restore_job_v1',
  'now_draft',
  'pending_records',
  'user_custom_anchors',
  'vector.avatar.model.remembered.v1',
  'vector.avatar.model.preference.v1',
  'user_ai_key',
  'vector_recovery_hash',
]);
export const knownLegacyKey = (key: string) =>
  domainKeys.has(key) || key.startsWith('past-supplement-draft:');
export const legacyMirrorKeys = () => Object.keys(localStorage).filter(knownLegacyKey).sort();
export async function legacyKeyNames() {
  return (await keys(legacyStore)).map(String).filter(knownLegacyKey).sort();
}
export async function legacyMediaKeys() {
  const db = await openMediaDatabase('keyval-store-media-blobs');
  try {
    return await new Promise<IDBValidKey[]>((resolve, reject) => {
      const req = db.transaction(MEDIA_BLOB_STORE).objectStore(MEDIA_BLOB_STORE).getAllKeys();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}
export async function legacyMedia(id: IDBValidKey) {
  const db = await openMediaDatabase('keyval-store-media-blobs');
  try {
    return await new Promise<MediaBlobRecord>((resolve, reject) => {
      const req = db.transaction(MEDIA_BLOB_STORE).objectStore(MEDIA_BLOB_STORE).get(id);
      req.onsuccess = () => (req.result ? resolve(req.result) : reject(new Error('旧媒体已变更')));
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}
const ids = [
  K.passwordHash,
  K.passwordSalt,
  'vector_pwd_hash_local-user',
  'vector_pwd_salt_local-user',
];
// Verify the credentials from the same snapshot as the records being imported.
export function sourceCredentials(data: Record<string, unknown>, mirrors: Record<string, string>) {
  const values = ids.map((key) => data[key] ?? mirrors[key]);
  const index = values[0] ? 0 : 2;
  if (
    ids.some((key) => data[key] != null && mirrors[key] != null && data[key] !== mirrors[key]) ||
    (values[0] && values[2] && (values[0] !== values[2] || values[1] !== values[3]))
  ) {
    throw new Error('发现不同版本的口令保护信息，请保留旧资料并分别核对。');
  }
  if (values[index] && typeof values[index] !== 'string')
    throw new Error('旧资料保护信息损坏。请保留网站数据。');
  if ((values[1] || values[3]) && !values[index])
    throw new Error('旧资料保护信息不完整，请保留网站数据。');
  return { hash: values[index] as string | undefined, salt: String(values[index + 1] ?? '') };
}
export async function credentials() {
  const stored = await getMany(ids, legacyStore);
  return sourceCredentials(Object.fromEntries(ids.map((key, i) => [key, stored[i]])), localStorage);
}
export async function detectLegacy() {
  const { hash } = await credentials();
  if (hash) return 'protected' as const;
  const meaningful = (key: string, value: unknown) => {
    if (key === K.initializedFlag || key === K.semanticEmbeddings) return false;
    if (value === undefined || value === null || value === '') return false;
    if (typeof value === 'string' && /^\s*(?:\[\s*\]|\{\s*\}|null)\s*$/.test(value)) return false;
    if (Array.isArray(value)) return value.length > 0;
    return true;
  };
  const names = await legacyKeyNames();
  const records = await getMany(names, legacyStore);
  if (
    legacyMirrorKeys().some((key) => meaningful(key, localStorage.getItem(key))) ||
    names.some((key, i) => meaningful(key, records[i])) ||
    (await legacyMediaKeys()).length
  )
    return 'existing' as const;
  return 'empty' as const;
}
