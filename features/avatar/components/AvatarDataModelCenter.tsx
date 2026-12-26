import '../../../styles/lazy/avatar.css';
import './avatarGuidance.css';
import React, { useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, LockKeyhole } from 'lucide-react';
import { useLockVaultAction } from '../../../hooks/useVaultLock';
import { isLocalAvatarOnly, readAvatarModel, readAvatarModelPreference } from '../api/avatarModel';
import { useAppStore } from '../../../stores/appStore';
import { activeSpace } from '../../../services/spaceSession';
import { storageHealth } from '../../../services/storageHealth';
import { folderStatus, backupChanged } from '../../../services/folderBackup';
import { backupStatusKey, readBackupStatus, backupSummary } from './settingsSection';
import { SpacePreferences } from './SpacePreferences';
import { AvatarModelSettings } from './AvatarModelSettings';
import { AvatarReliabilityAssistant } from './AvatarReliabilityAssistant';
import { useAvatarLanguage } from '../../../hooks/useSharedLanguage';

/** A separate scroll surface, independent of the Now writing grid. */
export function AvatarDataModelCenter({
  initialModelOpen = false,
  onBack,
  onOpenDraft,
  showToast,
}: {
  initialModelOpen?: boolean;
  onBack: () => void;
  onOpenDraft: () => void;
  showToast: (message: string) => void;
}) {
  const localOnly = isLocalAvatarOnly();
  const [modelOpen, setModelOpen] = useState(initialModelOpen && !localOnly);
  const [privacy, setPrivacy] = useState(localOnly);
  const nestedPrivacy = privacy && !localOnly;
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const privacyButton = useRef<HTMLButtonElement>(null);
  const returning = useRef(false);
  const backButton = useRef<HTMLButtonElement>(null);
  const modelButton = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const target = privacy
      ? backButton.current
      : returning.current
        ? privacyButton.current
        : initialModelOpen
          ? modelButton.current
          : backButton.current;
    backButton.current?.closest('main')?.scrollTo(0, 0);
    target?.focus({ preventScroll: true });
  }, [initialModelOpen, privacy]);
  const { t } = useAvatarLanguage();
  const lockVault = useLockVaultAction();
  const model = readAvatarModel();
  const preferred = readAvatarModelPreference();
  return (
    <main
      className="avatar-data-model-center"
      data-navigation-level="detail"
      data-testid="avatar-data-model-center"
    >
      <header className="avatar-data-model-center__header">
        <button
          ref={backButton}
          type="button"
          disabled={busy}
          onClick={() => {
            if (!nestedPrivacy) return onBack();
            returning.current = true;
            setEditing(false);
            setRestoring(false);
            setPrivacy(false);
          }}
          aria-label={
            nestedPrivacy ? t('返回设置', 'Back to settings') : t('返回分身', 'Back to Avatar')
          }
        >
          <ChevronLeft size={18} aria-hidden="true" />
          {nestedPrivacy ? t('设置', 'Settings') : t('分身', 'Avatar')}
        </button>
        {lockVault && (
          <button type="button" className="settings-lock" onClick={lockVault}>
            <LockKeyhole aria-hidden size={15} />
            {t('立即锁定', 'Lock now')}
          </button>
        )}
        <h1>{privacy ? t('隐私与数据', 'Privacy and data') : t('设置', 'Settings')}</h1>
      </header>
      {privacy ? (
        <div className="privacy-page">
          {!restoring && <SpacePreferences busy={busy} setBusy={setBusy} onEditing={setEditing} />}
          {!editing && (
            <AvatarReliabilityAssistant
              task="backup"
              settings={{ busy, setBusy, onRestore: setRestoring }}
              onOpenDraft={onOpenDraft}
              showToast={showToast}
            />
          )}
        </div>
      ) : (
        <>
          <button
            type="button"
            ref={privacyButton}
            className="avatar-settings-row"
            aria-label={t('隐私与数据', 'Privacy and data')}
            aria-describedby="privacy-status"
            onClick={() => setPrivacy(true)}
          >
            <span className="avatar-settings-row__copy">
              <strong>{t('隐私与数据', 'Privacy and data')}</strong>
              <PrivacyStatus />
            </span>
            <ChevronRight aria-hidden size={18} />
          </button>
          <button
            type="button"
            ref={modelButton}
            className="avatar-settings-row"
            onClick={() => setModelOpen(true)}
            aria-label={t('配置模型', 'Configure model')}
            aria-describedby="avatar-connection-status"
            aria-haspopup="dialog"
          >
            <span className="avatar-settings-row__copy">
              <strong>{t('模型连接', 'Model connection')}</strong>
              <span id="avatar-connection-status">
                {model
                  ? t('已配置', 'Configured') + ' · ' + model.model
                  : preferred?.model
                    ? preferred.model + ' · ' + t('需填写 API Key', 'API key required')
                    : t('尚未连接服务商', 'No provider configured')}
              </span>
            </span>
            <ChevronRight aria-hidden="true" size={18} />
          </button>
        </>
      )}
      {modelOpen && (
        <AvatarModelSettings
          onClose={() => setModelOpen(false)}
          onSaved={() => showToast(t('模型配置已更新', 'Model settings updated'))}
        />
      )}
    </main>
  );
}

function PrivacyStatus() {
  const { t, language } = useAvatarLanguage();
  const userId = useAppStore((state) => state.userId);
  const [summary, setSummary] = useState('');
  React.useEffect(() => {
    let revision = 0;
    const refresh = async () => {
      const current = ++revision;
      const manual = readBackupStatus(backupStatusKey(userId));
      const [health, folder] = await Promise.all([
        storageHealth(),
        activeSpace() ? folderStatus().catch(() => undefined) : undefined,
      ]);
      if (current !== revision) return;
      if (health.level === 'critical' || health.level === 'high')
        setSummary(t('可用空间偏低', 'Storage low'));
      else setSummary(backupSummary(manual, folder, t, language));
    };
    void refresh();
    window.addEventListener(backupChanged, refresh);
    window.addEventListener('focus', refresh);
    return () => {
      revision++;
      window.removeEventListener(backupChanged, refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [userId, t, language]);
  return <span id="privacy-status">{summary}</span>;
}
