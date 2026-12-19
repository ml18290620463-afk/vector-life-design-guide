import { useId, useRef } from 'react';

import { activeSpace } from '../../../services/spaceSession';
import { useAvatarLanguage } from '../../../hooks/useSharedLanguage';
import { SilkButton } from '../../../components/silk/SilkButton';
import { StorageHealth } from './StorageHealth';
import { backupTime, type FolderState, type SettingsSection } from './settingsSection';

export type BackupView = 'home' | 'restore';
export type BackupStatus = {
  generatedAt?: number;
  checksum?: string;
  verifiedAt?: number;
  drilledAt?: number;
  canRestore?: boolean;
};
interface Props {
  status: string;
  view: BackupView;
  onNavigate: (view: BackupView) => void;
  busy: boolean;
  settings?: SettingsSection;
  encrypted: boolean;
  backupStatus: BackupStatus;
  restoreFile: File | null;
  selectFile: (file: File | null) => void;
  onFolder: (text: FolderState) => void;
  exportBackup: () => Promise<void>;
  verifyDownload: (file: File) => Promise<void>;
  exportRecoverableBackup: () => Promise<void>;
}
export function BackupActions({
  status,
  view,
  onNavigate,
  busy,
  settings,
  encrypted,
  backupStatus,
  restoreFile,
  selectFile,
  onFolder,
  exportBackup,
  verifyDownload,
  exportRecoverableBackup,
}: Props) {
  const { t, language } = useAvatarLanguage();
  const backupHintId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <>
      {view === 'restore' && (
        <div className="backup-nav">
          <span>{t('恢复备份', 'Restore backup')}</span>
          <button type="button" disabled={busy} onClick={() => onNavigate('home')}>
            {t('取消恢复', 'Cancel restore')}
          </button>
        </div>
      )}
      {view === 'restore' && !restoreFile && (
        <div className="storage-health">
          <button type="button" disabled={busy} onClick={() => inputRef.current?.click()}>
            {t('选择备份文件', 'Choose backup file')}
          </button>
        </div>
      )}
      {settings && activeSpace() && (
        <StorageHealth
          section={settings}
          view={view}
          onSelect={selectFile}
          selected={restoreFile ?? undefined}
          onFolder={onFolder}
        />
      )}
      {settings && (
        <div className="backup-heading">
          {view === 'home' && <h2>{t('备份与恢复', 'Backup and restore')}</h2>}
          <span>{status}</span>
        </div>
      )}
      <p hidden={view !== 'home'} className="avatar-reliability-card__hint" id={backupHintId}>
        {encrypted
          ? t(
              '加密备份与恢复密钥请分开保存。',
              'Keep this encrypted backup separate from your recovery key.',
            )
          : t('导出文件未加密', 'Unencrypted backup')}
      </p>
      {view === 'home' && (
        <div className="avatar-reliability-card__actions">
          <SilkButton
            type="button"
            variant="primary"
            className="avatar-reliability-card__primary-action"
            aria-describedby={backupHintId}
            onClick={() => void exportBackup()}
            disabled={busy}
          >
            {t('生成备份', 'Create backup')}
          </SilkButton>
          <button
            type="button"
            className="avatar-reliability-card__secondary-action"
            onClick={() => {
              if (!settings) inputRef.current?.click();
              else {
                onNavigate('restore');
              }
            }}
            disabled={busy}
          >
            {t('恢复备份', 'Restore backup')}
          </button>
        </div>
      )}
      {view === 'home' && (
        <details name="backup-tools" className="avatar-reliability-card__recovery">
          <summary>{t('备份工具', 'Backup tools')}</summary>
          {backupStatus.checksum && activeSpace() && (
            <div className="storage-health">
              {backupStatus.verifiedAt ? (
                <p role="status">
                  {t('下载文件已通过恢复演练', 'Downloaded file passed restore check')}
                </p>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    const origin = activeSpace();
                    const input = document.createElement('input');
                    input.type = 'file';
                    input.accept = '.json,application/json';
                    input.onchange = () => {
                      const file = input.files?.[0];
                      if (file && activeSpace() === origin) void verifyDownload(file);
                    };
                    input.click();
                  }}
                >
                  {t('核验上次下载的备份', 'Verify last download')}
                </button>
              )}
            </div>
          )}
          {(!settings || backupStatus.drilledAt) && (
            <div role="status" className="avatar-reliability-card__status">
              {!settings && (
                <p>
                  {backupStatus.generatedAt
                    ? `上次生成备份 · ${backupTime(backupStatus.generatedAt, language)}`
                    : '尚无本机完整备份生成记录。'}
                </p>
              )}
              {backupStatus.drilledAt && (
                <p>
                  {t('最近演练', 'Last restore check')} ·{' '}
                  {backupTime(backupStatus.drilledAt, language)} ·{' '}
                  {backupStatus.canRestore
                    ? t('可恢复', 'Restorable')
                    : t('存在冲突', 'Conflicts found')}
                </p>
              )}
            </div>
          )}

          <p>{t('仅在记录无法读取时使用抢救备份。', 'Use salvage only for unreadable records.')}</p>
          <button
            type="button"
            className="avatar-reliability-card__text-action"
            aria-describedby={backupHintId}
            onClick={() => void exportRecoverableBackup()}
            disabled={busy}
          >
            {t('生成可抢救备份', 'Create salvage backup')}
          </button>
        </details>
      )}
      <input
        ref={inputRef}
        hidden
        type="file"
        accept="application/json,.json"
        onChange={(event) => {
          selectFile(event.target.files?.[0] ?? null);
          event.currentTarget.value = '';
        }}
      />
    </>
  );
}
