import { useId, useRef } from 'react';
import { ChevronRight } from 'lucide-react';
import { activeSpace } from '../../../services/spaceSession';
import { useAvatarLanguage } from '../../../hooks/useSharedLanguage';
import { SilkButton } from '../../../components/silk/SilkButton';
import { StorageHealth } from './StorageHealth';
import type { SettingsSection } from './settingsSection';

export type BackupView = 'home' | 'restore' | 'settings';
export type BackupStatus = {
  generatedAt?: number;
  checksum?: string;
  verifiedAt?: number;
  drilledAt?: number;
  canRestore?: boolean;
};
interface Props {
  view: BackupView;
  onNavigate: (view: BackupView) => void;
  busy: boolean;
  collapsible?: SettingsSection;
  encrypted: boolean;
  backupStatus: BackupStatus;
  restoreFile: File | null;
  selectFile: (file: File | null) => void;
  onSummary: (text: string) => void;
  exportBackup: () => Promise<void>;
  verifyDownload: (file: File) => Promise<void>;
  exportRecoverableBackup: () => Promise<void>;
}
export function BackupActions({
  view,
  onNavigate,
  busy,
  collapsible,
  encrypted,
  backupStatus,
  restoreFile,
  selectFile,
  onSummary,
  exportBackup,
  verifyDownload,
  exportRecoverableBackup,
}: Props) {
  const { t } = useAvatarLanguage();
  const backupHintId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <>
      {view !== 'home' && (
        <div className="backup-nav">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              onNavigate('home');
            }}
          >
            <ChevronRight size={15} aria-hidden />
            {t('返回', 'Back')}
          </button>
          <span>
            {view === 'restore'
              ? t('恢复备份', 'Restore backup')
              : t('备份设置', 'Backup settings')}
          </span>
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
              if (!collapsible) inputRef.current?.click();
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
      {collapsible && view === 'home' && (
        <button
          type="button"
          className="backup-more"
          disabled={busy}
          onClick={() => {
            onNavigate('settings');
          }}
        >
          {t('备份设置', 'Backup settings')}
          <ChevronRight aria-hidden size={15} />
        </button>
      )}
      {view === 'restore' && !restoreFile && (
        <div className="storage-health">
          <button type="button" disabled={busy} onClick={() => inputRef.current?.click()}>
            {t('选择备份文件', 'Choose backup file')}
          </button>
        </div>
      )}
      {collapsible && activeSpace() && (
        <StorageHealth
          section={collapsible}
          view={view}
          onSelect={selectFile}
          selected={restoreFile ?? undefined}
          onSummary={onSummary}
        />
      )}
      {(view === 'settings' || !collapsible) && (
        <>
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
          {(!collapsible || backupStatus.drilledAt) && (
            <div role="status" className="avatar-reliability-card__status">
              {!collapsible && (
                <p>
                  {backupStatus.generatedAt
                    ? `上次生成备份 · ${new Date(backupStatus.generatedAt).toLocaleString()}`
                    : '尚无本机完整备份生成记录。'}
                </p>
              )}
              {backupStatus.drilledAt && (
                <p>
                  最近演练 · {new Date(backupStatus.drilledAt).toLocaleString()} ·{' '}
                  {backupStatus.canRestore ? '可恢复' : '存在冲突'}
                </p>
              )}
            </div>
          )}
          <details name="backup-tools" className="avatar-reliability-card__recovery">
            <summary>{t('换设备与数据抢救', 'Transfer and recovery')}</summary>
            <p>
              {t(
                '换设备前先生成备份。仅在记录无法读取时使用抢救备份。',
                'Back up before switching devices. Use salvage only for unreadable records.',
              )}
            </p>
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
        </>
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
