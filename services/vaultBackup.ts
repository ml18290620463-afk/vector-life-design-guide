import { withRestoreLock, settleMediaRestore } from './mediaRestoreRecovery';
import { listMediaBlobIds } from './mediaBlobService';
import { checkedState, restoreKeys, prepareRestoreProtection } from './vaultRestoreGuard';
import { activeSpace, legacyCheckpoint, type LegacyReceipt } from './spaceSession';
import type { VaultBackup, VaultRecoveryDrill } from './vaultBackupTypes';
export type { VaultBackup, VaultRecoveryDrill } from './vaultBackupTypes';
import { mergeFutureBackup } from './vaultBackupNormalization';
import { scrubFutureSources } from './futureSourceErasure';
import { recoverBackupRestore } from './vaultBackupRecovery';
export { recoverBackupRestore } from './vaultBackupRecovery';
import {
  normalizeAvatarBackupPayload,
  readLegacyAvatarBackupCaches,
} from './avatarOntologyMigration';
import { plaintextEntries } from './vaultBackupEntries';
import {
  avatarBackupKeys,
  exportAvatarCheckpoint,
  prepareAvatarCheckpointRestore,
  assignAvatarCheckpoint,
} from './avatarOntologyBackupCheckpoint';
import { withAvatarSession } from './avatarOntologySessionGuard';
import { AVATAR_ONTOLOGY_KEY } from './avatarOntologyKey';
import type { AvatarOntologySnapshot } from './avatarOntologyStore';
import { mergeAvatarOntologyBackup } from './avatarOntologyBackup';
import { canonical, materialRows, mergeRows, scalarDomain } from './vaultBackupNormalization';
import { accountLocalStorage } from './accountScope';
import { normalizeFutureDrafts, type FutureDraftSnapshot } from './futureDraftRepository';
import { PAST_PROCESSING_KEY } from './pastProcessingCache';
import { PRIVATE_DRAFT_KEY, FUTURE_DRAFT_KEY } from './privateDraftKey';
import { loadNowDraft, type DraftSnapshot } from './nowDraftRepository';
import type { ActionItem, DiaryEntry } from '../types';
import { DiaryStorageKeys as K } from './diaryStorage';
import { stateFrom } from './futureRepository';
import {
  rawVaultTransaction,
  preparedVaultTransaction,
  BACKUP_RESTORE_JOB as RESTORE_JOB,
} from './vaultTransaction';
import { SecurityService } from './securityService';
import { useAppStore } from '../stores/appStore';
import { encryptVaultBackupFile } from './vaultBackupFile';
import { recoverSourceDeletion } from './sourceDeletion';
import {
  DELETION_TOMBSTONES_KEY,
  hashDeletedId,
  mergeDeletionTombstones,
  tombstoneBlocksEntry,
  readDeletionTombstones,
  blockedOntologyRows,
} from './deletionTombstone';
import { storedArray, withLegacyValue } from './vaultLegacyRead';
import { decodeEntries, type UnreadableEntry } from './readableEntries';
import { materialReferencesForBackup, summarizeVaultBackupContent } from './vaultBackupSummary';
import {
  validateBackupMedia,
  attachBackupMedia,
  decodeBackupMedia,
  stageBackupMediaRestore,
  rollbackBackupMediaRestore,
} from './vaultBackupMedia';

import { cacheKeys, domainsFor, validateVaultBackup } from './vaultBackupValidation';
export { validateVaultBackup } from './vaultBackupValidation';
const mergeValues = (name: string, current: unknown[], incoming: unknown[]) =>
  name === PAST_PROCESSING_KEY
    ? []
    : scalarDomain(name)
      ? [...new Set([...current, ...incoming])]
      : mergeRows(current, incoming);
export class UnreadableRecordsError extends Error {
  constructor(readonly count: number) {
    super(`有 ${count} 条记录无法解密，未导出任何文件`);
  }
}

async function snapshotVaultBackup(
  version: string,
  userId?: string,
  allowProtected = false,
  allowUnreadableEntries = false,
  includeMedia = true,
) {
  const domains = domainsFor(userId);
  await loadNowDraft();
  await recoverSourceDeletion();
  await recoverBackupRestore();
  const snapshot = await preparedVaultTransaction(
    [
      ...Object.values(domains),
      K.future,
      K.passwordHash,
      PRIVATE_DRAFT_KEY,
      FUTURE_DRAFT_KEY,
      ...avatarBackupKeys,
      DELETION_TOMBSTONES_KEY,
    ],
    async (v) => {
      if (activeSpace() && !v[K.passwordHash]) throw new Error('缺少加密信息，已停止备份。');
      if (!allowProtected && (v[K.passwordHash] || accountLocalStorage.getItem(K.passwordHash)))
        throw new Error('完整备份暂不支持加密资料库，未导出任何文件');
      const data = Object.fromEntries(
        Object.entries(domains).map(([name, key]) => [name, storedArray(v[key], key) ?? []]),
      ) as VaultBackup['vault']['data'];
      data.materials = materialRows(data.materials);
      const decoded = await decodeEntries(
        data.entries as DiaryEntry[],
        useAppStore.getState().masterPassword,
      );
      if (decoded.unreadableEntries.length && !allowUnreadableEntries)
        throw new UnreadableRecordsError(decoded.unreadableEntries.length);
      data.entries = decoded.entries;
      const omitted = new Set(decoded.unreadableEntries.map((entry) => entry.id));
      if (omitted.size) data.actions = scrubFutureSources(data.actions, omitted);
      const caches = Object.fromEntries(
        cacheKeys.map((key) => [key, JSON.parse(accountLocalStorage.getItem(key) ?? '[]')]),
      );
      const result: VaultBackup = {
        type: 'vector-vault-backup',
        schemaVersion: 3,
        version,
        exportedAt: new Date().toISOString(),
        entryCount: data.entries.length,
        entries: data.entries as DiaryEntry[],
        vault: {
          data,
          deletionTombstones: readDeletionTombstones(v[DELETION_TOMBSTONES_KEY]),
          migrationCheckpoint: await exportAvatarCheckpoint(v),
          ...(v[AVATAR_ONTOLOGY_KEY] !== undefined
            ? { ontology: structuredClone(v[AVATAR_ONTOLOGY_KEY]) as AvatarOntologySnapshot }
            : {}),
          future: (() => {
            const future = stateFrom(
              withLegacyValue(v[K.future], K.future),
              storedArray<ActionItem>(v[K.actions], K.actions) ?? [],
            );
            if (omitted.size) {
              future.events = future.events.filter(
                (event) => !event.sourceEntryId || !omitted.has(event.sourceEntryId),
              );
              return scrubFutureSources(future, omitted);
            }
            return future;
          })(),
          caches: { ...caches, ...readLegacyAvatarBackupCaches() },
          futureDrafts: (v[FUTURE_DRAFT_KEY] as FutureDraftSnapshot | undefined)?.drafts ?? {},
          draft: (v[PRIVATE_DRAFT_KEY] as DraftSnapshot | undefined)?.draft ?? null,
        },
      };
      result.vault = {
        ...result.vault,
        ...(await normalizeAvatarBackupPayload(
          result.vault,
          useAppStore.getState().masterPassword,
        )),
      };
      validateVaultBackup(result);
      return {
        backup: result,
        skippedEntries: decoded.unreadableEntries,
        protectedVault: Boolean(v[K.passwordHash] ?? accountLocalStorage.getItem(K.passwordHash)),
      };
    },
    true,
  );
  if (includeMedia) {
    await attachBackupMedia(snapshot.backup);
    validateBackupMedia(snapshot.backup);
  }
  return snapshot;
}
// Private folder writer streams encrypted media separately, one attachment at a time.
export async function folderSnapshot(userId?: string) {
  const session = activeSpace();
  if (!session) throw new Error('请先解锁私人空间');
  const { backup } = await snapshotVaultBackup('1.1.0', userId, true, false, false);
  if (activeSpace() !== session) throw new Error('私人空间已锁定');
  return backup;
}
/** Legacy plaintext API deliberately rejects a protected vault. UI uses the file API. */
export async function exportVaultBackup(version: string, userId?: string) {
  return (await snapshotVaultBackup(version, userId)).backup;
}
export async function exportVaultBackupFile(version: string, userId?: string) {
  return withAvatarSession(async (assertCurrent) => {
    const session = useAppStore.getState();
    const { backup, protectedVault } = await snapshotVaultBackup(version, userId, true);
    assertCurrent();
    const result = protectedVault
      ? await encryptVaultBackupFile(backup, session.masterPassword ?? '', activeSpace()?.slots)
      : backup;
    assertCurrent();
    return result;
  });
}
/** Explicitly produces a usable copy of readable records after damage. The source vault is never changed. */
export async function exportRecoverableVaultBackupFile(version: string, userId?: string) {
  return withAvatarSession(async (assertCurrent) => {
    const session = useAppStore.getState();
    const { backup, protectedVault, skippedEntries } = await snapshotVaultBackup(
      version,
      userId,
      true,
      true,
    );
    assertCurrent();
    const file = protectedVault
      ? await encryptVaultBackupFile(backup, session.masterPassword ?? '', activeSpace()?.slots)
      : backup;
    assertCurrent();
    return { file, skippedEntries } as {
      file: VaultBackup | Awaited<ReturnType<typeof encryptVaultBackupFile>>;
      skippedEntries: UnreadableEntry[];
    };
  });
}
/** Computes a restore result in memory only. It does not create restore jobs or write any vault key. */
export async function drillVaultBackupRestore(
  backup: VaultBackup,
  mode: 'merge' | 'replace' = 'merge',
  userId?: string,
  backupPassword?: string,
): Promise<VaultRecoveryDrill> {
  backup = structuredClone(backup);
  validateVaultBackup(backup);
  validateBackupMedia(backup);
  backup.vault = {
    ...backup.vault,
    ...(await normalizeAvatarBackupPayload(backup.vault, backupPassword ?? null)),
  };
  const keys = restoreKeys(userId);
  return preparedVaultTransaction(
    keys,
    async (v) => {
      const stateAtCheck = {
        vault: checkedState(v, keys),
        mediaIds: mode === 'replace' ? await listMediaBlobIds() : undefined,
      };
      const current = await decodeEntries(
        (storedArray(v[K.entries], K.entries) as DiaryEntry[]) ?? [],
        useAppStore.getState().masterPassword,
      );
      const conflicts = current.unreadableEntries.map(
        (entry) => `本机记录无法读取：${entry.id}（${entry.reason}）`,
      );
      const deleted = new Map(
        readDeletionTombstones(v[DELETION_TOMBSTONES_KEY]).map((item) => [item.entityIdHash, item]),
      );
      const resurrected = (
        await Promise.all(
          backup.entries.map(async (entry) => ({
            entry,
            tombstone: deleted.get(await hashDeletedId(entry.id)),
          })),
        )
      ).filter(({ entry, tombstone }) => tombstoneBlocksEntry(tombstone, entry));
      if (resurrected.length)
        conflicts.push(`备份含 ${resurrected.length} 条已删除的旧记录，恢复前须单独确认`);
      const blockedGraphRows = await blockedOntologyRows(backup.vault.ontology, [
        ...deleted.values(),
      ]);
      if (blockedGraphRows.length)
        conflicts.push(`备份含 ${blockedGraphRows.length} 条已删除的旧认知资料，恢复前须单独确认`);
      try {
        mergeFutureBackup(
          stateFrom(
            withLegacyValue(v[K.future], K.future),
            storedArray<ActionItem>(v[K.actions], K.actions) ?? [],
          ),
          backup.vault.future,
          mode,
        );
      } catch (error) {
        conflicts.push(error instanceof Error ? error.message : '未来资料无法恢复');
      }
      try {
        mergeAvatarOntologyBackup(v[AVATAR_ONTOLOGY_KEY], backup.vault.ontology, mode);
        await prepareAvatarCheckpointRestore(
          v,
          backup.vault,
          mode,
          backupPassword,
          useAppStore.getState().masterPassword ?? backupPassword ?? null,
        );
      } catch (error) {
        conflicts.push(error instanceof Error ? error.message : '认知资料无法恢复');
      }
      const byId = new Map(current.entries.map((entry) => [entry.id, entry]));
      for (const entry of backup.entries) {
        const old = byId.get(entry.id);
        if (mode === 'merge' && old && canonical(old) !== canonical(entry))
          conflicts.push(`记录编号冲突：${entry.id}`);
      }
      const oldDraft = v[PRIVATE_DRAFT_KEY] as DraftSnapshot | undefined;
      const oldFutureDraft = v[FUTURE_DRAFT_KEY] as FutureDraftSnapshot | undefined;
      const incomingFutureDrafts = normalizeFutureDrafts(backup.vault.futureDrafts);
      const localFutureDrafts = normalizeFutureDrafts(oldFutureDraft?.drafts);
      const draftConflicts = Object.keys(incomingFutureDrafts).filter(
        (key) =>
          localFutureDrafts[key] &&
          canonical(localFutureDrafts[key]) !== canonical(incomingFutureDrafts[key]),
      );
      if (mode === 'merge' && draftConflicts.length) conflicts.push('本机和备份存在不同规划草稿');

      if (
        mode === 'merge' &&
        backup.vault.draft &&
        oldDraft?.draft &&
        canonical(backup.vault.draft) !== canonical(oldDraft.draft)
      )
        conflicts.push('本机和备份都存在不同草稿');
      const totalAfter =
        mode === 'replace'
          ? backup.entries.length
          : new Set([
              ...current.entries.map((entry) => entry.id),
              ...backup.entries.map((entry) => entry.id),
            ]).size;
      return {
        mode,
        checkedState: stateAtCheck,
        canRestore: conflicts.length === 0,
        onlyDeletedItems:
          conflicts.length > 0 &&
          conflicts.length === Number(resurrected.length > 0) + Number(blockedGraphRows.length > 0),
        importedCount: backup.entries.length,
        totalAfter,
        conflicts,
        resurrectionCount: resurrected.length + blockedGraphRows.length,
        dataCounts: Object.fromEntries(
          Object.entries(backup.vault.data).map(([key, rows]) => [key, rows.length]),
        ),
        materialReferences: materialReferencesForBackup(backup),
        externalReferenceLimitations:
          '演练不会访问外部链接、本机媒体或网络资源，也不会写入当前资料库。内嵌素材可随备份恢复；网页链接仅保存地址。',
      };
    },
    true,
  );
}
export async function importVaultBackup(
  backup: VaultBackup,
  mode: 'merge' | 'replace' = 'merge',
  userId?: string,
  backupPassword?: string,
  confirmation:
    | boolean
    | { confirmResurrection: boolean; checkedState: VaultRecoveryDrill['checkedState'] } = false,
  verifiedLegacyCopy?: LegacyReceipt,
) {
  const confirmResurrection =
    typeof confirmation === 'boolean' ? confirmation : confirmation.confirmResurrection;
  const keys = restoreKeys(userId);
  const assertUnchanged = (values: Record<string, unknown>) => {
    if (
      typeof confirmation !== 'boolean' &&
      confirmation.checkedState.vault !== checkedState(values, keys)
    ) {
      throw new Error('检查后本机资料已变化。请重新检查备份，再决定是否恢复。');
    }
  };
  if (verifiedLegacyCopy && (mode !== 'merge' || !activeSpace()))
    throw new Error('旧资料只能合并到已解锁的私人空间。');
  backup = structuredClone(backup);
  const { summary, protection } = await withAvatarSession(async (assertCurrent) => {
    const domains = domainsFor(userId);
    validateVaultBackup(backup);
    const media = decodeBackupMedia(backup);
    if (activeSpace()) await (await import('./folderBackup')).beforeRisk();
    assertCurrent();
    backup.vault = {
      ...backup.vault,
      ...(await normalizeAvatarBackupPayload(backup.vault, backupPassword ?? null)),
    };
    assertCurrent();
    await recoverSourceDeletion();
    await recoverBackupRestore();
    return withRestoreLock(async (journal) => {
      assertCurrent();
      if (journal) {
        if (await rawVaultTransaction([RESTORE_JOB], (v) => Boolean(v[RESTORE_JOB]), true))
          throw new Error('另一页面已恢复资料，请重新检查备份。');
        await settleMediaRestore(false);
        assertCurrent();
      }
      const protection = await prepareRestoreProtection(backupPassword);
      assertCurrent();
      // Reject stale previews before touching media. Recheck inside the transaction
      // as another tab could still write between this read and the actual commit.
      if (typeof confirmation !== 'boolean')
        await preparedVaultTransaction(keys, assertUnchanged, true);
      const previousMedia = await stageBackupMediaRestore(
        media,
        mode,
        assertCurrent,
        protection?.password,
        typeof confirmation === 'boolean' ? undefined : confirmation.checkedState.mediaIds,
        journal,
      );
      let summary;
      try {
        summary = await preparedVaultTransaction(
          [
            ...keys,
            K.backup,
            K.initializedFlag,
            K.semanticEmbeddings,
            RESTORE_JOB,
            ...(verifiedLegacyCopy ? [legacyCheckpoint] : []),
          ],
          async (v) => {
            assertCurrent();
            assertUnchanged(v);
            // The receipt must never exist without the corresponding records and media.
            if (verifiedLegacyCopy) {
              if (v[legacyCheckpoint]) throw new Error('本机旧资料已导入。');
              v[legacyCheckpoint] = verifiedLegacyCopy;
            }
            const localTombstones = readDeletionTombstones(v[DELETION_TOMBSTONES_KEY]);
            const deleted = new Map(localTombstones.map((item) => [item.entityIdHash, item]));
            const resurrected = (
              await Promise.all(
                backup.entries.map(async (entry) => ({
                  entry,
                  tombstone: deleted.get(await hashDeletedId(entry.id)),
                })),
              )
            ).filter(({ entry, tombstone }) => tombstoneBlocksEntry(tombstone, entry));
            const blockedGraphRows = await blockedOntologyRows(
              backup.vault.ontology,
              localTombstones,
            );
            if ((resurrected.length || blockedGraphRows.length) && !confirmResurrection)
              throw new Error(
                `备份含 ${resurrected.length + blockedGraphRows.length} 条删除后留下的旧资料，请在恢复预览中确认后重试`,
              );
            const explicitlyRestored = new Set(
              confirmResurrection
                ? resurrected.map(({ tombstone }) => tombstone!.entityIdHash)
                : [],
            );
            if (confirmResurrection) {
              for (const row of backup.vault.ontology?.objects ?? []) {
                if (blockedGraphRows.includes(row.id))
                  explicitlyRestored.add(await hashDeletedId(row.id, 'cognitive_object'));
              }
              for (const row of backup.vault.ontology?.edges ?? []) {
                if (blockedGraphRows.includes(row.id))
                  explicitlyRestored.add(await hashDeletedId(row.id, 'ontology_edge'));
              }
            }
            v[DELETION_TOMBSTONES_KEY] = mergeDeletionTombstones(
              localTombstones.filter((item) => !explicitlyRestored.has(item.entityIdHash)),
              readDeletionTombstones(backup.vault.deletionTombstones),
            ).filter((item) => !explicitlyRestored.has(item.entityIdHash));
            const ontology = mergeAvatarOntologyBackup(
              v[AVATAR_ONTOLOGY_KEY],
              backup.vault.ontology,
              mode,
            );
            const targetPassword =
              protection?.password ??
              ((v[K.passwordHash] ?? accountLocalStorage.getItem(K.passwordHash))
                ? useAppStore.getState().masterPassword
                : null);
            const checkpoint = await prepareAvatarCheckpointRestore(
              v,
              backup.vault,
              mode,
              backupPassword,
              targetPassword,
            );
            assignAvatarCheckpoint(v, checkpoint, ontology);
            const existingEntries = await plaintextEntries(
              (storedArray(v[K.entries], K.entries) as DiaryEntry[]) ?? [],
              useAppStore.getState().masterPassword,
            );
            const oldDraft = v[PRIVATE_DRAFT_KEY] as DraftSnapshot | undefined;
            const oldFutureDraft = v[FUTURE_DRAFT_KEY] as FutureDraftSnapshot | undefined;
            const incomingFutureDrafts = normalizeFutureDrafts(backup.vault.futureDrafts);
            const localFutureDrafts = normalizeFutureDrafts(oldFutureDraft?.drafts);
            const draftConflicts = Object.keys(incomingFutureDrafts).filter(
              (key) =>
                localFutureDrafts[key] &&
                canonical(localFutureDrafts[key]) !== canonical(incomingFutureDrafts[key]),
            );
            if (mode === 'merge' && draftConflicts.length)
              throw new Error('本机和备份存在不同规划草稿，请先保存本机规划后再合并。');

            const incomingDraft = backup.vault.draft;
            if (
              mode === 'merge' &&
              incomingDraft &&
              oldDraft?.draft &&
              canonical(incomingDraft) !== canonical(oldDraft.draft)
            )
              throw new Error('本机和备份都存在不同草稿，请先保存本机草稿为记录后再合并。');
            const nextDraft =
              mode === 'replace'
                ? (incomingDraft ?? null)
                : (oldDraft?.draft ?? incomingDraft ?? null);
            const data = {} as VaultBackup['vault']['data'];
            for (const [name, key] of Object.entries(domains)) {
              const incoming =
                name === 'entries'
                  ? await plaintextEntries(backup.entries, backupPassword ?? null)
                  : backup.vault.data[name as keyof typeof domains];
              data[name as keyof typeof domains] =
                mode === 'replace'
                  ? incoming
                  : mergeValues(
                      name,
                      name === 'entries'
                        ? existingEntries
                        : name === 'materials'
                          ? materialRows(storedArray(v[key], key) ?? [])
                          : (storedArray(v[key], key) ?? []),
                      incoming,
                    );
            }
            const current = stateFrom(
              withLegacyValue(v[K.future], K.future),
              storedArray<ActionItem>(v[K.actions], K.actions) ?? [],
            );
            const future = mergeFutureBackup(current, backup.vault.future, mode);
            const caches = Object.fromEntries(
              cacheKeys.map((key) => [
                key,
                mode === 'replace'
                  ? (backup.vault.caches[key] ?? [])
                  : mergeValues(
                      key,
                      JSON.parse(accountLocalStorage.getItem(key) ?? '[]'),
                      backup.vault.caches[key] ?? [],
                    ),
              ]),
            );
            validateVaultBackup({
              ...backup,
              entries: data.entries,
              entryCount: data.entries.length,
              vault: { data, future, caches, ontology },
            });
            if (targetPassword && !activeSpace())
              data.entries = await Promise.all(
                (data.entries as DiaryEntry[]).map(async (entry) => ({
                  ...entry,
                  content: await SecurityService.encrypt(entry.content, targetPassword),
                  isEncrypted: true,
                  supplements: entry.supplements
                    ? await Promise.all(
                        entry.supplements.map(async (supplement) => ({
                          ...supplement,
                          content: await SecurityService.encrypt(
                            supplement.content,
                            targetPassword,
                          ),
                          isEncrypted: true,
                        })),
                      )
                    : undefined,
                })),
              );
            for (const [name, key] of Object.entries(domains))
              v[key] = data[name as keyof typeof domains];
            if (ontology !== undefined) v[AVATAR_ONTOLOGY_KEY] = ontology;
            v[FUTURE_DRAFT_KEY] = {
              revision: (oldFutureDraft?.revision ?? 0) + 1,
              drafts:
                mode === 'replace'
                  ? incomingFutureDrafts
                  : { ...incomingFutureDrafts, ...localFutureDrafts },
            };
            v[PRIVATE_DRAFT_KEY] = { revision: (oldDraft?.revision ?? 0) + 1, draft: nextDraft };
            v[K.future] = future;
            v[K.backup] = data.entries;
            v[K.initializedFlag] = true;
            v[K.semanticEmbeddings] = undefined;
            v[RESTORE_JOB] = { caches, mirrorKeys: Object.values(domains) };
            const restored = summarizeVaultBackupContent({
              mediaBlobs: backup.mediaBlobs,
              entries: data.entries as DiaryEntry[],
              vault: { data, future, draft: nextDraft, caches, ontology },
            });
            return {
              importedCount: backup.entries.length,
              totalAfter: data.entries.length,
              mode,
              restored,
            };
          },
          false,
          protection,
          assertCurrent,
        );
      } catch (error) {
        // Locking after the primary transaction completed can still reject its
        // promise. Leave the journal for unlock instead of undoing committed data.
        if (journal) assertCurrent();
        await rollbackBackupMediaRestore(previousMedia, error);
        throw error;
      }
      return { summary, protection };
    });
  });
  if (protection) useAppStore.setState({ masterPassword: protection.password, isUnlocked: true });
  try {
    await recoverBackupRestore();
  } catch {
    throw new Error('数据已导入，本地缓存待恢复。请重新打开页面后检查，无需重复导入。');
  }
  return summary;
}
