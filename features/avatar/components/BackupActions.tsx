import { useId, useLayoutEffect, useRef } from 'react';

import { activeSpace } from '../../../services/spaceSession';
import { useAvatarLanguage } from '../../../hooks/useSharedLanguage';
import { SilkButton } from '../../../components/silk/SilkButton';
import { StorageHealth } from './StorageHealth';
import { type FolderState, type SettingsSection } from './settingsSection';

export type BackupView = 'home' | 'restore';
export type BackupStatus = {
  generatedAt?: number;
  checksum?: string;
  verifiedAt?: number;
};
interface Props {
  status: string;
  view: BackupView;
  onNavigate: (view: BackupView) => void;
  busy: boolean;
  settings?: SettingsSection;
  encrypted: boolean;
  offerCheck: boolean;
  skipped: number;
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
  offerCheck,
  skipped,
  restoreFile,
  selectFile,
  onFolder,
  exportBackup,
  verifyDownload,
  exportRecoverableBackup,
}: Props) {
  const { t } = useAvatarLanguage();
  const origin = activeSpace();
  const verifyRef = useRef<HTMLInputElement>(null);
  const restoreButton = useRef<HTMLButtonElement>(null);
  const chooseButton = useRef<HTMLButtonElement>(null);
  const previousView = useRef(view);
  useLayoutEffect(() => {
    if (!settings || busy || previousView.current === view) return;
    previousView.current = view;
    const target = view === 'restore' ? chooseButton.current : restoreButton.current;
    target?.focus();
  }, [view, busy, settings]);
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
          <button
            ref={chooseButton}
            type="button"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
          >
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
          <span role="status">{status}</span>
        </div>
      )}
      <p
        hidden={encrypted || view !== 'home'}
        className="avatar-reliability-card__hint"
        id={backupHintId}
      >
        {encrypted
          ? t(
              '加密备份与恢复密钥请分开保存。',
              'Keep this encrypted backup separate from your recovery key.',
            )
          : t('导出文件未加密', 'Unencrypted backup')}
      </p>
      {view === 'home' && (
        <div
          className="avatar-reliability-card__actions"
          data-verify={(offerCheck && !restoreFile) || undefined}
        >
          {offerCheck && !restoreFile ? (
            <>
              <SilkButton
                type="button"
                variant="primary"
                className="avatar-reliability-card__primary-action"
                disabled={busy}
                onClick={() => verifyRef.current?.click()}
              >
                {t('核验下载文件', 'Verify downloaded file')}
              </SilkButton>
              <input
                ref={verifyRef}
                hidden
                type="file"
                accept=".json,application/json"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (file && activeSpace() === origin) void verifyDownload(file);
                }}
              />
              <button
                type="button"
                className="avatar-reliability-card__secondary-action"
                aria-describedby={backupHintId}
                disabled={busy}
                onClick={() => void exportBackup()}
              >
                {t('生成备份', 'Create backup')}
              </button>
            </>
          ) : (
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
          )}
          <button
            ref={restoreButton}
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
      {view === 'home' && !restoreFile && skipped > 0 && (
        <div className="storage-health">
          <p role="alert">
            {t(
              `${skipped} 条记录无法读取，备份将跳过这些记录。`,
              `${skipped} unreadable records will be skipped.`,
            )}
          </p>
          <button
            type="button"
            disabled={busy}
            aria-describedby={backupHintId}
            onClick={() => void exportRecoverableBackup()}
          >
            {t('备份可读取的内容', 'Back up readable data')}
          </button>
        </div>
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
