import { BackupActions, type BackupView, type BackupStatus } from './BackupActions';
import { activeSpace } from '../../../services/spaceSession';
import { accountLocalStorage } from '../../../services/accountScope';
import { useCallback, useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { useAvatarLanguage } from '../../../hooks/useSharedLanguage';
import type { AvatarReliabilityTask } from '../state/avatarReliabilityTasks';
import { useAppStore } from '../../../stores/appStore';
import {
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

import { backupTime, type SettingsSection } from './settingsSection';

interface Props {
  task: AvatarReliabilityTask;
  collapsible?: SettingsSection;
  onOpenDraft: () => void;
  showToast: (message: string) => void;
}

export function AvatarReliabilityAssistant({ task, onOpenDraft, showToast, collapsible }: Props) {
  const { t, language } = useAvatarLanguage();
  const expanded = collapsible?.expanded ?? true;
  const [view, setView] = useState<BackupView>('home');
  const { isUnlocked, masterPassword, userId } = useAppStore();
  const statusKey = `vector:backup-status:v1:${userId ?? 'local'}`;
  const readStatus = useCallback(() => {
    try {
      const value = JSON.parse(accountLocalStorage.getItem(statusKey) || '{}');
      if (!value || typeof value !== 'object') return {};
      return {
        checksum: typeof value.checksum === 'string' ? value.checksum : undefined,
        verifiedAt: typeof value.verifiedAt === 'number' ? value.verifiedAt : undefined,
        generatedAt:
          Number.isFinite(value.generatedAt) && value.generatedAt > 0
            ? (value.generatedAt as number)
            : undefined,
        drilledAt:
          Number.isFinite(value.drilledAt) && value.drilledAt > 0
            ? (value.drilledAt as number)
            : undefined,
        canRestore:
          typeof value.canRestore === 'boolean' ? (value.canRestore as boolean) : undefined,
      };
    } catch {
      return {};
    }
  }, [statusKey]);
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
  const [folderSummary, setFolderSummary] = useState('');
  const [reminderHidden, setReminderHidden] = useState(false);
  const [localBusy, setLocalBusy] = useState(false);
  const busy = collapsible?.busy ?? localBusy;
  const setBusy = collapsible?.setBusy ?? setLocalBusy;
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

  const selectFile = (file: File | null) => {
    if (file && collapsible) setView('restore');
    setRestorePassword('');
    setResurrectionConfirmed(false);
    setRestoreFile(file);
    setInspection(null);
    setDrill(null);
    setRestoreResult(null);
    setReplaceConfirmed(false);
    setRestoreMode('merge');
    setError('');
  };
  const exportBackup = async () => {
    setBusy(true);
    setError('');
    try {
      const backup = await exportVaultBackupFile('1.1.0', userId);
      const date = new Date().toISOString().slice(0, 10);
      const content = JSON.stringify(backup);
      await downloadTextFile(content, `vector-backup-${date}.json`, 'application/json');
      const checksum = activeSpace()
        ? await (
            await import('../../../services/folderArchive')
          ).digest(new TextEncoder().encode(content).buffer as ArrayBuffer)
        : undefined;
      remember({ generatedAt: Date.now(), checksum, verifiedAt: undefined });
      showToast(
        isEncryptedVaultBackup(backup)
          ? t('已生成加密备份，请核对下载文件', 'Encrypted backup generated. Check your downloads.')
          : t('已生成备份，请核对下载文件', 'Backup generated. Check your downloads.'),
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '生成备份失败，请重试');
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
        throw new Error(t('恢复演练发现冲突，请检查备份。', 'Restore check found conflicts.'));
      if (activeSpace() === session) remember({ verifiedAt: Date.now() });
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
      if (!skippedEntries.length) {
        setError('当前没有无法读取的记录，请使用普通备份。');
        return;
      }
      await downloadTextFile(
        JSON.stringify(file),
        `vector-recovery-backup-${new Date().toISOString().slice(0, 10)}.json`,
        'application/json',
      );
      showToast(`已生成可抢救备份，跳过 ${skippedEntries.length} 条无法读取的记录`);
      setError(
        `未写入或修改当前资料库。未包含：${skippedEntries.map((entry) => `${entry.id}（${entry.reason}）`).join('；')}`,
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '生成可抢救备份失败');
    } finally {
      setBusy(false);
    }
  };

  const restoreBackup = async () => {
    if (!restoreFile || busy) return;
    if (!inspection || inspection.needsPassword) {
      setError('请先检查备份内容后再恢复。');
      return;
    }
    if (restoreMode === 'replace' && !replaceConfirmed) {
      setError('请确认替换会使资料回到备份创建时刻。');
      return;
    }
    if (drill?.resurrectionCount && !resurrectionConfirmed) {
      setError('旧备份包含删除后留下的记录，请先查看演练结果并明确确认。');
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

  const inspectBackup = async () => {
    if (!restoreFile || busy) return;
    setBusy(true);
    setError('');
    setInspection(null);
    try {
      setInspection(
        await (
          await import('../../../services/folderArchive')
        ).inspectSelection(restoreFile, restorePassword),
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '检查失败，请确认备份文件或密令');
    } finally {
      setBusy(false);
    }
  };

  const drillRestore = async () => {
    if (!restoreFile || busy) return;
    setBusy(true);
    setError('');
    setDrill(null);
    try {
      const { value: backup, sourcePassword } = await (
        await import('../../../services/folderArchive')
      ).openSelection(restoreFile, restorePassword, masterPassword ?? undefined);
      const result = await drillVaultBackupRestore(
        backup as VaultBackup,
        restoreMode,
        userId,
        sourcePassword,
      );
      setDrill(result);
      setResurrectionConfirmed(false);
      remember({ drilledAt: Date.now(), canRestore: result.canRestore });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '演练失败，请检查备份文件或密令');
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
      {collapsible && (
        <button
          type="button"
          className="avatar-settings-row"
          aria-expanded={expanded}
          aria-controls="avatar-backup-options"
          aria-label={t('备份与恢复', 'Backup and restore')}
          aria-describedby="avatar-backup-summary"
          disabled={busy}
          onClick={collapsible.onToggle}
        >
          <span className="avatar-settings-row__copy">
            <strong>{t('备份与恢复', 'Backup and restore')}</strong>
            <span id="avatar-backup-summary">
              {folderSummary ||
                (backupStatus.generatedAt
                  ? t('上次生成备份', 'Last backup generated') +
                    ' · ' +
                    backupTime(backupStatus.generatedAt, language)
                  : t('尚未备份', 'No complete backup on this device'))}
            </span>
          </span>
          <ChevronRight aria-hidden="true" size={18} />
        </button>
      )}
      <div id={collapsible ? 'avatar-backup-options' : undefined} hidden={!expanded}>
        <aside
          className="avatar-reliability-card avatar-reliability-card--backup"
          aria-label="备份与恢复"
        >
          {!collapsible && <span className="avatar-reliability-card__eyebrow">备份与恢复</span>}
          <BackupActions
            view={view}
            busy={busy}
            collapsible={collapsible}
            encrypted={!!masterPassword}
            backupStatus={backupStatus}
            restoreFile={restoreFile}
            selectFile={selectFile}
            onSummary={setFolderSummary}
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
                {!collapsible && <span>恢复备份</span>}
                <p>已选择：{restoreFile.name}</p>
              </div>
              <input
                value={restorePassword}
                onChange={(event) => {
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
              <button type="button" onClick={() => void inspectBackup()} disabled={busy}>
                {busy ? '检查中…' : '检查备份'}
              </button>
              {inspection && (
                <section className="avatar-reliability-inspection" aria-label="备份检查结果">
                  <p className="avatar-reliability-inspection__title">备份资料范围</p>
                  {inspection.needsPassword ? (
                    <p>输入备份时的口令或恢复密钥后可核对内容。</p>
                  ) : (
                    <>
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
                    </>
                  )}
                  {!inspection.needsPassword &&
                  inspection.contentSummary?.materialReferences.externalLink ? (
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
                      onChange={() => {
                        setRestoreMode('merge');
                        setDrill(null);
                        setReplaceConfirmed(false);
                        setResurrectionConfirmed(false);
                      }}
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
                      onChange={() => {
                        setRestoreMode('replace');
                        setDrill(null);
                        setReplaceConfirmed(false);
                        setResurrectionConfirmed(false);
                      }}
                    />
                    <label htmlFor="restore-mode-replace">
                      <strong>替换恢复</strong>
                      <small>备份将覆盖本机的经历、规划、草稿和已确认的分身记忆。</small>
                    </label>
                  </div>
                  <button type="button" onClick={() => void drillRestore()} disabled={busy}>
                    {busy ? '演练中…' : '隔离恢复演练'}
                  </button>
                  {drill && (
                    <section
                      className="avatar-reliability-inspection"
                      aria-label="隔离恢复演练结果"
                    >
                      <p>
                        {drill.canRestore
                          ? '演练通过，可以恢复。'
                          : drill.resurrectionCount > 0
                            ? '检测到旧备份中的已删除记录；默认保持删除，只有明确勾选恢复旧版本后才会继续。'
                            : '演练发现冲突：实际恢复会中止。'}
                      </p>
                      <p>
                        将导入记录：{drill.importedCount}；演练后记录：{drill.totalAfter}
                      </p>
                      {drill.conflicts.length > 0 && <p>冲突：{drill.conflicts.join('；')}</p>}
                      {drill.resurrectionCount > 0 && (
                        <label className="avatar-reliability-restore__confirm">
                          <input
                            type="checkbox"
                            checked={resurrectionConfirmed}
                            onChange={(event) => setResurrectionConfirmed(event.target.checked)}
                          />
                          我确认恢复 {drill.resurrectionCount} 条此前已删除的旧记录
                        </label>
                      )}
                      <p>演练不写入本机资料库，也不访问网络。</p>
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
                      (Boolean(drill?.resurrectionCount) && !resurrectionConfirmed)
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
