import { mediaDatabaseName } from './mediaBlobDatabase';
import { dataSession, checkSession } from './spaceSession';
import { withRestoreLock, settleMediaRestore } from './mediaRestoreRecovery';
import { normalizeAvatarBackupPayload } from './avatarOntologyMigration';
import {
  avatarBackupKeys,
  exportAvatarCheckpoint,
  prepareAvatarCheckpointRestore,
  assignAvatarCheckpoint,
} from './avatarOntologyBackupCheckpoint';
import { withAvatarSession } from './avatarOntologySessionGuard';
import { AVATAR_ONTOLOGY_KEY } from './avatarOntologyKey';
import type { AvatarOntologySnapshot } from './avatarOntologyStore';
import { accountLocalStorage } from './accountScope';
import { DiaryStorageKeys as K } from './diaryStorage';
import {
  rawVaultTransaction,
  preparedVaultTransaction,
  BACKUP_RESTORE_JOB,
} from './vaultTransaction';
import { useAppStore } from '../stores/appStore';
import { PAST_PROCESSING_KEY } from './pastProcessingCache';
const cacheKeys = [PAST_PROCESSING_KEY, 'user_custom_anchors'] as const;
const RESTORE_JOB = BACKUP_RESTORE_JOB;

/** A persisted restore decision repairs the legacy local caches after a crash. */
const recoveries = new Map<string, Promise<void>>();
export function recoverBackupRestore(): Promise<void> {
  const name = mediaDatabaseName();
  const pending = recoveries.get(name);
  if (pending) return pending;
  const sessionAtStart = dataSession();
  const recovery = withRestoreLock(async (journal) => {
    checkSession(sessionAtStart);
    const committed = await rawVaultTransaction(
      [RESTORE_JOB],
      (v) => Boolean(v[RESTORE_JOB]),
      true,
    );
    checkSession(sessionAtStart);
    if (journal) await settleMediaRestore(committed);
    checkSession(sessionAtStart);
    if (!committed) return;
    // Boot must reach the unlock screen before an encrypted recovery job can run.
    const session = useAppStore.getState();
    const protectedVault = await rawVaultTransaction(
      [K.passwordHash],
      (v) => v[K.passwordHash] ?? accountLocalStorage.getItem(K.passwordHash),
      true,
    );
    if (protectedVault && (!session.isUnlocked || !session.masterPassword)) return;
    await withAvatarSession((assertCurrent) =>
      preparedVaultTransaction(
        [RESTORE_JOB, ...avatarBackupKeys],
        async (v) => {
          const job = v[RESTORE_JOB] as
            | { caches: Record<string, unknown[]>; mirrorKeys: string[] }
            | undefined;
          if (!job) return;
          const password = useAppStore.getState().masterPassword;
          const normalized = await normalizeAvatarBackupPayload(
            {
              caches: job.caches,
              ontology: v[AVATAR_ONTOLOGY_KEY] as AvatarOntologySnapshot | undefined,
              migrationCheckpoint: await exportAvatarCheckpoint(v),
            },
            password,
          );
          const checkpoint = await prepareAvatarCheckpointRestore(
            v,
            normalized,
            'merge',
            password ?? undefined,
            password,
          );
          assignAvatarCheckpoint(v, checkpoint, normalized.ontology);
          v[AVATAR_ONTOLOGY_KEY] = normalized.ontology;
          assertCurrent();
          for (const key of cacheKeys)
            accountLocalStorage.setItem(key, JSON.stringify(normalized.caches[key] ?? []));
          for (const key of job.mirrorKeys) accountLocalStorage.removeItem(key);
          accountLocalStorage.removeItem(K.backup);
          v[RESTORE_JOB] = undefined;
        },
        false,
        undefined,
        assertCurrent,
      ),
    );
  }).finally(() => {
    recoveries.delete(name);
  });
  recoveries.set(name, recovery);
  return recovery;
}
