import { BackupActions, type BackupView, type BackupStatus } from './BackupActions';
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
      /* Status is advisory; the file operation remains valid. */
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

  const [offerCheck, setOfferCheck] = useState(false);
  const [skipped, setSkipped] = useState(0);
  const ready =
    !!drill &&
    drill.mode === restoreMode &&
    (drill.canRestore || (drill.onlyDeletedItems && resurrectionConfirmed));
  const selectFile = (file: File | null) => {
    if (busy) return;
    setSkipped(0);
    setOfferCheck(false);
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
    setOfferCheck(false);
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
      setOfferCheck(!!checksum);
      remember({ generatedAt: Date.now(), checksum, verifiedAt: undefined });
      showToast(
        isEncryptedVaultBackup(backup)
          ? t('已生成加密备份', 'Encrypted backup generated.')
          : t('备份已生成', 'Backup generated.'),
      );
    } catch (caught) {
      if (caught instanceof UnreadableRecordsError) setSkipped(caught.count);
      else setError(caught instanceof Error ? caught.message : '生成备份失败，请重试');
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
        setOfferCheck(false);
        showToast(t('下载文件已核验', 'Download verified'));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : t('文件未通过核验', 'File verification failed'));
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
        setError('当前没有无法读取的记录，请使用普通备份。');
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
      setError(caught instanceof Error ? caught.message : '部分备份生成失败');
    } finally {
      setBusy(false);
    }
  };

  const restoreBackup = async () => {
    if (!restoreFile || busy) return;
    if (!inspection || inspection.needsPassword || !ready) {
      setError('请先检查备份内容后再恢复。');
      return;
    }
    if (restoreMode === 'replace' && !replaceConfirmed) {
      setError('请确认替换会使资料回到备份创建时刻。');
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
        resurrectionConfirmed,
      );
      setRestoreFile(null);
      setRestorePassword('');
      setReplaceConfirmed(false);
      setResurrectionConfirmed(false);
      setInspection(null);
      setDrill(null);
      setView('home');
      setRestoreResult({ mode: summary.mode, restored: summary.restored });
      showToast(`已${restoreMode === 'merge' ? '合并' : '恢复'} ${summary.importedCount} 条记录`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '恢复失败，请检查备份文件后重试');
    } finally {
      setBusy(false);
    }
  };

  const inspectBackup = async (file: File, credential: string, mode: 'merge' | 'replace') => {
    if (busy) return;
    setBusy(true);
    setError('');
    setInspection(null);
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
      setError(caught instanceof Error ? caught.message : '检查失败，请确认备份文件或口令');
    } finally {
      setBusy(false);
    }
  };

  if (task === 'draft') {
    return (
      <aside className="avatar-reliability-card" aria-label="草稿协助">
        <span className="avatar-reliability-card__eyebrow">未完成记录</span>
        <button type="button" onClick={onOpenDraft}>
          前往现在继续记录
        </button>
      </aside>
    );
  }

  if (task === 'security') {
    const protectedVault = Boolean(isUnlocked && masterPassword);
    return (
      <aside className="avatar-reliability-card" aria-label="数据保护状态">
        <span className="avatar-reliability-card__eyebrow">资料保护</span>
        <p>
          {protectedVault ? '本机资料库已加密并解锁，分身无法读取密令。' : '加密资料库尚未解锁。'}
        </p>
      </aside>
    );
  }

  return (
    <>
      <div id={settings ? 'avatar-backup-options' : undefined}>
        <aside
          className="avatar-reliability-card avatar-reliability-card--backup"
          aria-label="备份与恢复"
        >
          {!settings && <span className="avatar-reliability-card__eyebrow">备份与恢复</span>}
          <BackupActions
            status={backupSummary(backupStatus.generatedAt, folder, t, language)}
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
                {!settings && <span>恢复备份</span>}
                <p>已选择：{restoreFile.name}</p>
              </div>
              {(!inspection || inspection.needsPassword || !drill) && (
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
                    placeholder="备份时的口令或恢复密钥"
                    aria-label="备份密令"
                  />
                  <button
                    type="button"
                    onClick={() => void inspectBackup(restoreFile, restorePassword, restoreMode)}
                    disabled={busy}
                  >
                    {busy ? '检查中…' : '检查备份'}
                  </button>
                </>
              )}
              {inspection && !inspection.needsPassword && (
                <section className="avatar-reliability-inspection" aria-label="备份检查结果">
                  <p className="avatar-reliability-inspection__title">备份资料范围</p>
                  <p>
                    备份创建于：
                    {inspection.exportedAt
                      ? new Date(inspection.exportedAt).toLocaleString()
                      : '未知时间'}
                  </p>
                  {inspection.contentSummary && (
                    <BackupSummary summary={inspection.contentSummary} />
                  )}
                  <p>备份不含模型密钥和设备密码。</p>
                  {inspection.contentSummary?.materialReferences.externalLink ? (
                    <p>网页链接只保留地址；链接失效后无法由备份恢复网页内容。</p>
                  ) : null}
                </section>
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
                      onChange={() => void inspectBackup(restoreFile, restorePassword, 'merge')}
                    />
                    <label htmlFor="restore-mode-merge">
                      <strong>合并恢复（推荐）</strong>
                      <small>保留本机资料，导入备份。相同编号的内容有冲突时停止恢复。</small>
                    </label>
                  </div>
                  <div className="avatar-reliability-restore__option">
                    <input
                      id="restore-mode-replace"
                      type="radio"
                      name="restore-mode"
                      checked={restoreMode === 'replace'}
                      disabled={busy}
                      onChange={() => void inspectBackup(restoreFile, restorePassword, 'replace')}
                    />
                    <label htmlFor="restore-mode-replace">
                      <strong>替换恢复</strong>
                      <small>备份将覆盖本机的经历、规划、草稿和已确认的分身记忆。</small>
                    </label>
                  </div>
                  {drill && !drill.canRestore && (
                    <section className="avatar-reliability-inspection" role="alert">
                      {!drill.onlyDeletedItems && <p>资料存在冲突，无法按当前方式恢复。</p>}
                      {drill.onlyDeletedItems && drill.resurrectionCount > 0 && (
                        <label className="avatar-reliability-restore__confirm">
                          <input
                            type="checkbox"
                            checked={resurrectionConfirmed}
                            onChange={(event) => setResurrectionConfirmed(event.target.checked)}
                          />
                          我确认恢复 {drill.resurrectionCount} 条此前已删除的资料
                        </label>
                      )}
                    </section>
                  )}
                  {restoreMode === 'replace' && (
                    <label className="avatar-reliability-restore__confirm">
                      <input
                        type="checkbox"
                        checked={replaceConfirmed}
                        onChange={(event) => setReplaceConfirmed(event.target.checked)}
                      />
                      我确认用备份替换当前资料与分身的已确认理解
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
                    {busy ? '处理中…' : restoreMode === 'merge' ? '合并恢复' : '替换恢复'}
                  </button>
                </>
              )}
            </div>
          )}
          {restoreResult && (
            <section className="avatar-reliability-inspection" aria-label="恢复结果">
              <p className="avatar-reliability-inspection__title">
                已完成{restoreResult.mode === 'merge' ? '合并' : '替换'}恢复
              </p>
              <p>现在共有：</p>
              <BackupSummary summary={restoreResult.restored} includeMaterials={false} />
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

function BackupSummary({
  summary,
  includeMaterials = true,
}: {
  summary: VaultBackupContentSummary;
  includeMaterials?: boolean;
}) {
  return (
    <>
      <p>
        经历 {summary.entries} · 补充 {summary.supplements}
        {includeMaterials
          ? ` · 素材 ${summary.materials}（其中 ${summary.portableMaterials} 项已随备份保存）`
          : ''}
      </p>
      <p>
        定向 {summary.directions} · 推进 {summary.progress} · 动态 {summary.events}
      </p>
      <p>
        已确认记忆 {summary.confirmedMemories} · 对话 {summary.conversations}
      </p>
      <p>未完成草稿：{summary.hasDraft ? '包含' : '未包含'}</p>
    </>
  );
}
