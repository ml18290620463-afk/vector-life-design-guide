import type { VaultBackup } from './vaultBackupTypes';
import { validateAvatarOntology } from './avatarOntologyValidation';
import {
  canonical,
  validateBackupEntries,
  validateBackupLinks,
  rows,
  scalarDomain,
  strings,
  type Row,
} from './vaultBackupNormalization';
import { normalizeFutureDrafts } from './futureDraftRepository';
import { PAST_PROCESSING_KEY } from './pastProcessingCache';
import { normalizeNowDraft } from './nowDraftRepository';
import type { ActionItem } from '../types';
import {
  DiaryStorageKeys as K,
  getMaterialsStorageKey,
  getSelectedStarsStorageKey,
} from './diaryStorage';
import { stateFrom } from './futureRepository';
import { readDeletionTombstones } from './deletionTombstone';
export const domainsFor = (userId?: string) => ({
  entries: K.entries,
  principles: K.principles,
  links: K.patternPrincipleLinks,
  actions: K.actions,
  guidingStars: K.guidingStars,
  containers: K.containers,
  materials: getMaterialsStorageKey(userId),
  selectedStars: getSelectedStarsStorageKey(userId),
});
const domains = domainsFor();
export const cacheKeys = [PAST_PROCESSING_KEY, 'user_custom_anchors'] as const;
export function validateVaultBackup(value: unknown): asserts value is VaultBackup {
  const b = value as VaultBackup;
  if (
    !b ||
    b.type !== 'vector-vault-backup' ||
    ![2, 3].includes(b.schemaVersion) ||
    !b.vault?.data ||
    !b.vault.caches ||
    !Array.isArray(b.entries) ||
    b.entryCount !== b.entries.length
  )
    throw new Error('完整备份格式无效');
  for (const name of Object.keys(domains) as (keyof typeof domains)[]) {
    if (scalarDomain(name)) strings(b.vault.data[name]);
    else rows(b.vault.data[name]);
  }
  if (canonical(b.entries) !== canonical(b.vault.data.entries)) throw new Error('备份记录不一致');
  validateBackupEntries(b.entries);
  if (b.vault.ontology !== undefined) validateAvatarOntology(b.vault.ontology);
  readDeletionTombstones(b.vault.deletionTombstones);
  b.vault.future = stateFrom(b.vault.future, b.vault.data.actions as ActionItem[]);
  if (b.vault.draft) normalizeNowDraft(b.vault.draft);
  normalizeFutureDrafts(b.vault.futureDrafts);
  for (const key of cacheKeys) {
    if (key === PAST_PROCESSING_KEY && b.vault.caches[key] === undefined) continue;
    if (scalarDomain(key)) strings(b.vault.caches[key]);
    else rows(b.vault.caches[key]);
  }
  validateBackupLinks(b.entries, b.vault.data.actions as Row[], b.vault.future);
}
