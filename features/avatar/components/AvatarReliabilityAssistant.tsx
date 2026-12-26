import { BackupActions, type BackupView, type BackupStatus } from './BackupActions';
import { BackupInspectionPanel, BackupSummary } from './BackupSummary';
import { activeSpace } from '../../../services/spaceSession';
import { accountLocalStorage } from '../../../services/accountScope';
import { useCallback, useEffect, useState } from 'react';

import { useAvatarLanguage } from '../../../hooks/useSharedLanguage';
import type { AvatarReliabilityTask } from '../state/avatarReliabilityTasks';
import { useAppStore } from '../../../stores/appStore';
import {
  UnreadableRecordsError,
  exportVaultBackupFile,
  exportRecoverableVaultBackupFile,
  drillVaultBackupRestore,
  importVaultBackup,
  type VaultRecoveryDrill,
  type VaultBackup,
} from '../../../services/vaultBackup';
import { isEncryptedVaultBackup } from '../../../services/vaultBackupFile';
import { downloadTextFile } from '../../../services/fileDownload';
import { type VaultBackupInspection } from '../../../services/vaultBackupInspection';
import type { VaultBackupContentSummary } from '../../../services/vaultBackupSummary';

import {
  backupSummary,
  type FolderState,
  readBackupStatus,
  backupStatusKey,
  type SettingsSection,
} from './settingsSection';

interface Props {
  task: AvatarReliabilityTask;
  settings?: SettingsSection;
  onOpenDraft: () => void;
  showToast: (message: string) => void;
}

export function AvatarReliabilityAssistant({ task, onOpenDraft, showToast, settings }: Props) {
  const { t, language } = useAvatarLanguage();

  const failure = (error: unknown, fallback: string) => {
    if (!(error instanceof Error)) return fallback;
    if (error.name === 'QuotaExceededError')
      return t('本机空间不足，请释放空间后重试。', 'Free up storage on this device and try again.');
    if (language !== 'en' || !/\p{Script=Han}/u.test(error.message))
      return error.message || fallback;
    if (error.message.includes('重新检查'))
      return 'Local data changed. Recheck the backup before restoring.';
    if (error.message.includes('无需重复导入'))
      return 'Data imported. Reopen the app to finish recovery. Do not import again.';
    if (error.message.includes('回滚'))
      return 'Media recovery is incomplete. Reopen the app and check your attachments.';
    return fallback;
  };

  const [view, changeView] = useState<BackupView>('home');
  const setView = (next: BackupView) => {
    changeView(next);
    settings?.onRestore(next === 'restore');
  };
  const { isUnlocked, masterPassword, userId } = useAppStore();
  const statusKey = backupStatusKey(userId);
  const readStatus = useCallback(() => readBackupStatus(statusKey), [statusKey]);
  const [backupStatus, setBackupStatus] = useState<BackupStatus>(readStatus);
  useEffect(() => {
    setBackupStatus(readStatus());
  }, [readStatus]);
  const remember = (patch: typeof backupStatus) => {
    const next = { ...backupStatus, ...patch };
    setBackupStatus(next);
    try {
      accountLocalStorage.setItem(statusKey, JSON.stringify(next));
    } catch {
      setError(
        t(
          '备份状态未能保存，请保留并核验下载文件。',
          'Backup status could not be saved. Keep and verify the downloaded file.',
        ),
      );
    }
  };
  const [folder, setFolder] = useState<FolderState>();
  const [reminderHidden, setReminderHidden] = useState(false);
  const [localBusy, setLocalBusy] = useState(false);
  const busy = settings?.busy ?? localBusy;
  const setBusy = settings?.setBusy ?? setLocalBusy;
  const [restoreFile, setRestoreFile] = useState<File | null>(null);
  const [restorePassword, setRestorePassword] = useState('');
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [replaceConfirmed, setReplaceConfirmed] = useState(false);
  const [resurrectionConfirmed, setResurrectionConfirmed] = useState(false);
  const [error, setError] = useState('');
  const [inspection, setInspection] = useState<VaultBackupInspection | null>(null);
  const [drill, setDrill] = useState<VaultRecoveryDrill | null>(null);
  const [restoreResult, setRestoreResult] = useState<{
    mode: 'merge' | 'replace';
    restored: VaultBackupContentSummary;
  } | null>(null);

  const offerCheck = !!backupStatus.checksum && !backupStatus.verifiedAt && !!activeSpace();
  const [skipped, setSkipped] = useState(0);
  const ready =
    !!drill &&
    drill.mode === restoreMode &&
    (drill.canRestore || (drill.onlyDeletedItems && resurrectionConfirmed));
  const selectFile = (file: File | null) => {
    if (busy) return;
    setSkipped(0);
    if (file && settings) setView('restore');
    setRestorePassword('');
    setResurrectionConfirmed(false);
    setRestoreFile(file);
    setInspection(null);
    setDrill(null);
    setRestoreResult(null);
    setReplaceConfirmed(false);
    setRestoreMode('merge');
    setError('');
    if (file) void inspectBackup(file, '', 'merge');
  };
  const exportBackup = async () => {
    setBusy(true);
    setError('');
    setSkipped(0);
    setRestoreResult(null);
    const session = activeSpace();
    try {
      const backup = await exportVaultBackupFile('1.1.0', userId);
      const date = new Date().toISOString().slice(0, 10);
      const content = JSON.stringify(backup);

      const checksum = activeSpace()
        ? await (
            await import('../../../services/folderArchive')
          ).digest(new TextEncoder().encode(content).buffer as ArrayBuffer)
        : undefined;
      if (activeSpace() !== session) return;
      await downloadTextFile(content, `vector-backup-${date}.json`, 'application/json');
      if (activeSpace() !== session) return;
      remember({ generatedAt: Date.now(), checksum, verifiedAt: undefined });
      if (!checksum || !settings) {
        showToast(
          isEncryptedVaultBackup(backup)
            ? t('已生成加密备份', 'Encrypted backup generated.')
            : t('备份已生成', 'Backup generated.'),
        );
      }
    } catch (caught) {
      if (caught instanceof UnreadableRecordsError) setSkipped(caught.count);
      else
        setError(
          failure(caught, t('生成备份失败，请重试', 'Backup creation failed. Please try again.')),
        );
    } finally {
      setBusy(false);
    }
  };

  const verifyDownload = async (file: File) => {
    const session = activeSpace();
    if (!session || busy) return;
    setBusy(true);
    setError('');
    try {
      const { digest } = await import('../../../services/folderArchive');
      const bytes = await file.arrayBuffer();
      if ((await digest(bytes)) !== backupStatus.checksum)
        throw new Error(t('请选择上次生成的备份文件。', 'Choose the most recent download.'));
      const { decryptVaultBackupFile } = await import('../../../services/vaultBackupFile');
      const backup = await decryptVaultBackupFile(
        JSON.parse(new TextDecoder().decode(bytes)),
        session.secret,
      );
      if (activeSpace() !== session) return;
      const result = await drillVaultBackupRestore(
        backup as VaultBackup,
        'replace',
        userId,
        session.secret,
      );
      if (!result.canRestore)
        throw new Error(
          t('备份与本机资料存在冲突，请核对文件。', 'Restore check found conflicts.'),
        );
      if (activeSpace() === session) {
        remember({ verifiedAt: Date.now() });
        showToast(t('下载文件已核验', 'Download verified'));
      }
    } catch (e) {
      setError(failure(e, t('文件未通过核验', 'File verification failed')));
    } finally {
      setBusy(false);
    }
  };
  const exportRecoverableBackup = async () => {
    setBusy(true);
    setError('');
    try {
      const { file, skippedEntries } = await exportRecoverableVaultBackupFile('1.1.0', userId);
      if (skippedEntries.length !== skipped) {
        setSkipped(skippedEntries.length);
        if (skippedEntries.length) return;
      }
      if (!skippedEntries.length) {
        setError(
          t(
            '当前没有无法读取的记录，请使用普通备份。',
            'No unreadable records found. Use a standard backup.',
          ),
        );
        return;
      }
      await downloadTextFile(
        JSON.stringify(file),
        `vector-recovery-backup-${new Date().toISOString().slice(0, 10)}.json`,
        'application/json',
      );
      setSkipped(0);
      showToast(
        t(
          `已生成部分备份，跳过 ${skippedEntries.length} 条记录`,
          `Partial backup created. Skipped ${skippedEntries.length} records.`,
        ),
      );
    } catch (caught) {
      setError(failure(caught, t('部分备份生成失败', 'Partial backup creation failed.')));
    } finally {
      setBusy(false);
    }
  };

  const restoreBackup = async () => {
    if (!restoreFile || busy) return;
    if (!inspection || inspection.needsPassword || !ready) {
      setError(t('请先检查备份内容后再恢复。', 'Check the backup contents before restoring.'));
      return;
    }
    if (restoreMode === 'replace' && !replaceConfirmed) {
      setError(
        t(
          '请确认替换会使资料回到备份创建时刻。',
          'Confirm that replacing will revert your data to the backup timestamp.',
        ),
      );
      return;
    }
    setBusy(true);
    setError('');
    try {
      const { value: backup, sourcePassword } = await (
        await import('../../../services/folderArchive')
      ).openSelection(restoreFile, restorePassword, masterPassword ?? undefined);
      const summary = await importVaultBackup(
        backup as VaultBackup,
        restoreMode,
        userId,
        sourcePassword,
        restoreMode === 'replace' || resurrectionConfirmed
          ? { confirmResurrection: resurrectionConfirmed, checkedState: drill.checkedState }
          : false,
      );
      setRestoreFile(null);
      setRestorePassword('');
      setReplaceConfirmed(false);
      setResurrectionConfirmed(false);
      setInspection(null);
      setDrill(null);
      setView('home');
      setRestoreResult({ mode: summary.mode, restored: summary.restored });
      showToast(
        t(
          `已${restoreMode === 'merge' ? '合并' : '恢复'} ${summary.importedCount} 条记录`,
          `${restoreMode === 'merge' ? 'Merged' : 'Restored'} ${summary.importedCount} entries`,
        ),
      );
    } catch (caught) {
      if (restoreMode === 'replace' || resurrectionConfirmed) {
        setDrill(null);
        setReplaceConfirmed(false);
        setResurrectionConfirmed(false);
      }
      setError(
        failure(
          caught,
          t(
            '恢复失败，请检查备份文件后重试',
            'Restore failed. Check the backup file and try again.',
          ),
        ),
      );
    } finally {
      setBusy(false);
    }
  };

  const inspectBackup = async (
    file: File,
    credential: string,
    mode: 'merge' | 'replace',
    preserveInspection = false,
  ) => {
    if (busy) return;
    setBusy(true);
    setError('');
    if (!preserveInspection) setInspection(null);
    setDrill(null);
    setReplaceConfirmed(false);
    setResurrectionConfirmed(false);
    setRestoreMode(mode);
    const session = activeSpace();
    try {
      const { inspectSelection, openSelection } = await import('../../../services/folderArchive');
      if (!credential) {
        const info = await inspectSelection(file, '');
        if (activeSpace() !== session) return;
        setInspection(info);
        if (info.needsPassword) return;
      }
      const { value, sourcePassword } = await openSelection(
        file,
        credential,
        masterPassword ?? undefined,
      );
      if (activeSpace() !== session) return;
      if (credential) {
        const { inspectVaultBackup } = await import('../../../services/vaultBackupInspection');
        const info = await inspectVaultBackup(value);
        if (activeSpace() !== session) return;
        setInspection(info);
      }
      const result = await drillVaultBackupRestore(
        value as VaultBackup,
        mode,
        userId,
        sourcePassword,
      );
      if (activeSpace() === session) setDrill(result);
    } catch (caught) {
      setError(
        failure(
          caught,
          t(
            '检查失败，请确认备份文件或口令',
            'Check failed. Verify the backup file or passphrase.',
          ),
        ),
      );
    } finally {
      setBusy(false);
    }
  };

  if (task === 'draft') {
    return (
      <aside className="avatar-reliability-card" aria-label={t('草稿协助', 'Draft assistance')}>
        <span className="avatar-reliability-card__eyebrow">
          {t('未完成记录', 'Unfinished draft')}
        </span>
        <button type="button" onClick={onOpenDraft}>
          {t('前往现在继续记录', 'Continue writing in Now')}
        </button>
      </aside>
    );
  }

  if (task === 'security') {
    const protectedVault = Boolean(isUnlocked && masterPassword);
    return (
      <aside
        className="avatar-reliability-card"
        aria-label={t('数据保护状态', 'Data protection status')}
      >
        <span className="avatar-reliability-card__eyebrow">{t('资料保护', 'Data protection')}</span>
        <p>
          {protectedVault
            ? t(
                '本机资料库已加密并解锁，分身无法读取密令。',
                'Local vault is encrypted and unlocked. Avatar cannot read your passphrase.',
              )
            : t('加密资料库尚未解锁。', 'Encrypted vault is locked.')}
        </p>
      </aside>
    );
  }

  return (
    <>
      <div id={settings ? 'avatar-backup-options' : undefined}>
        <aside
          className="avatar-reliability-card avatar-reliability-card--backup"
          aria-label={t('备份与恢复', 'Backup and restore')}
        >
          {!settings && (
            <span className="avatar-reliability-card__eyebrow">
              {t('备份与恢复', 'Backup and restore')}
            </span>
          )}
          <BackupActions
            status={backupSummary(backupStatus, folder, t, language)}
            view={view}
            busy={busy}
            settings={settings}
            encrypted={!!masterPassword}
            offerCheck={offerCheck}
            skipped={skipped}
            restoreFile={restoreFile}
            selectFile={selectFile}
            onFolder={setFolder}
            exportBackup={exportBackup}
            verifyDownload={verifyDownload}
            exportRecoverableBackup={exportRecoverableBackup}
            onNavigate={(next) => {
              selectFile(null);
              setView(next);
            }}
          />
          {restoreFile && (
            <div className="avatar-reliability-restore">
              <div className="avatar-reliability-restore__heading">
                {!settings && <span>{t('恢复备份', 'Restore backup')}</span>}
                <p>
                  {t('已选择：', 'Selected: ')}
                  {restoreFile.name}
                </p>
              </div>
              {(!inspection || inspection.needsPassword) && (
                <>
                  {' '}
                  <input
                    disabled={busy}
                    value={restorePassword}
                    onChange={(event) => {
                      setError('');
                      setRestorePassword(event.target.value);
                      setInspection(null);
                      setReplaceConfirmed(false);
                      setResurrectionConfirmed(false);
                      setDrill(null);
                    }}
                    type="password"
                    autoComplete="off"
                    placeholder={t('备份时的口令或恢复密钥', 'Backup passphrase or recovery key')}
                    aria-label={t('备份密令', 'Backup passphrase')}
                  />
                  <button
                    type="button"
                    onClick={() => void inspectBackup(restoreFile, restorePassword, restoreMode)}
                    disabled={busy}
                  >
                    {busy ? t('检查中…', 'Checking…') : t('检查备份', 'Check backup')}
                  </button>
                </>
              )}
              {inspection && !inspection.needsPassword && (
                <BackupInspectionPanel inspection={inspection} language={language} t={t} />
              )}
              {inspection && !inspection.needsPassword && (
                <>
                  <div className="avatar-reliability-restore__option">
                    <input
                      id="restore-mode-merge"
                      type="radio"
                      name="restore-mode"
                      checked={restoreMode === 'merge'}
                      disabled={busy}
                      onChange={() =>
                        void inspectBackup(restoreFile, restorePassword, 'merge', true)
                      }
                    />
                    <label htmlFor="restore-mode-merge">
                      <strong>{t('合并恢复（推荐）', 'Merge restore (recommended)')}</strong>
                      <small>
                        {t(
                          '保留本机资料，导入备份。相同编号的内容有冲突时停止恢复。',
                          'Keep local data and import the backup. Stops if matching IDs conflict.',
                        )}
                      </small>
                    </label>
                  </div>
                  <div className="avatar-reliability-restore__option">
                    <input
                      id="restore-mode-replace"
                      type="radio"
                      name="restore-mode"
                      checked={restoreMode === 'replace'}
                      disabled={busy}
                      onChange={() =>
                        void inspectBackup(restoreFile, restorePassword, 'replace', true)
                      }
                    />
                    <label htmlFor="restore-mode-replace">
                      <strong>{t('替换恢复', 'Replace restore')}</strong>
                      <small>
                        {t(
                          '备份将覆盖本机的经历、规划、草稿和已确认的分身记忆。',
                          'Replaces local entries, plans, drafts, and confirmed avatar memories.',
                        )}
                      </small>
                    </label>
                  </div>
                  {!drill && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void inspectBackup(restoreFile, restorePassword, restoreMode, true)
                      }
                    >
                      {busy ? t('检查中…', 'Checking…') : t('重新检查', 'Recheck backup')}
                    </button>
                  )}
                  {drill && !drill.canRestore && (
                    <section className="avatar-reliability-inspection" role="alert">
                      {!drill.onlyDeletedItems && (
                        <p>
                          {t(
                            '资料存在冲突，无法按当前方式恢复。',
                            'Conflicts found. Cannot restore with this mode.',
                          )}
                        </p>
                      )}
                      {drill.onlyDeletedItems && drill.resurrectionCount > 0 && (
                        <label className="avatar-reliability-restore__confirm">
                          <input
                            type="checkbox"
                            checked={resurrectionConfirmed}
                            onChange={(event) => setResurrectionConfirmed(event.target.checked)}
                          />
                          {t(
                            `我确认恢复 ${drill.resurrectionCount} 条此前已删除的资料`,
                            `I confirm restoring ${drill.resurrectionCount} previously deleted items`,
                          )}
                        </label>
                      )}
                    </section>
                  )}
                  {restoreMode === 'replace' && drill && (
                    <label className="avatar-reliability-restore__confirm">
                      <input
                        type="checkbox"
                        checked={replaceConfirmed}
                        onChange={(event) => setReplaceConfirmed(event.target.checked)}
                      />
                      {t(
                        '我确认用备份替换当前资料与分身的已确认理解',
                        'I confirm replacing current data and confirmed avatar understandings with this backup',
                      )}
                    </label>
                  )}
                  <button
                    type="button"
                    onClick={() => void restoreBackup()}
                    disabled={
                      busy ||
                      !inspection ||
                      inspection.needsPassword ||
                      (restoreMode === 'replace' && !replaceConfirmed) ||
                      !ready
                    }
                  >
                    {busy
                      ? t('处理中…', 'Working…')
                      : restoreMode === 'merge'
                        ? t('合并恢复', 'Merge restore')
                        : t('替换恢复', 'Replace restore')}
                  </button>
                </>
              )}
            </div>
          )}
          {restoreResult && (
            <section
              className="avatar-reliability-inspection"
              aria-label={t('恢复结果', 'Restore result')}
            >
              <p className="avatar-reliability-inspection__title">
                {restoreResult.mode === 'merge'
                  ? t('已完成合并恢复', 'Merge restore complete')
                  : t('已完成替换恢复', 'Replace restore complete')}
              </p>
              <p>{t('现在共有：', 'Current totals:')}</p>
              <BackupSummary summary={restoreResult.restored} includeMaterials={false} t={t} />
            </section>
          )}
          {error && (
            <p className="avatar-reliability-card__error" role="alert">
              {error}
            </p>
          )}
        </aside>
      </div>
    </>
  );
}
