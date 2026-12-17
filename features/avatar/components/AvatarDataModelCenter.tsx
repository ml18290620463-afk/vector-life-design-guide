import '../../../styles/lazy/avatar.css';
import './avatarGuidance.css';
import React, { useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Info } from 'lucide-react';
import { readAvatarModel, readAvatarModelPreference } from '../api/avatarModel';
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
  const [modelOpen, setModelOpen] = useState(initialModelOpen);
  const backButton = useRef<HTMLButtonElement>(null);
  const modelButton = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const target = initialModelOpen ? modelButton.current : backButton.current;
    target?.focus({ preventScroll: true });
  }, [initialModelOpen]);
  const { t } = useAvatarLanguage();
  const model = readAvatarModel();
  const preferred = readAvatarModelPreference();
  return (
    <main className="avatar-data-model-center" data-testid="avatar-data-model-center">
      <header className="avatar-data-model-center__header">
        <button ref={backButton} type="button" onClick={onBack} aria-label={t('返回分身', 'Back to companion')}>
          <ChevronLeft size={18} aria-hidden="true" />
          {t('分身', 'Companion')}
        </button>
        <h1>{t('设置与备份', 'Settings and backup')}</h1>
      </header>
      <section className="avatar-backup-workspace">
        <AvatarReliabilityAssistant
          task="backup"
          collapsible
          onOpenDraft={onOpenDraft}
          showToast={showToast}
        />
      </section>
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
      <p className="avatar-data-model-center__note">
        <Info size={16} aria-hidden="true" />
        {t(
          '资料保存在当前浏览器中，不会自动同步。请定期备份，并在导出前确认加密状态。',
          'Data stays in this browser and does not sync automatically. Back up regularly and check encryption before exporting.',
        )}
      </p>
      {modelOpen && (
        <AvatarModelSettings
          onClose={() => setModelOpen(false)}
          onSaved={() => showToast(t('模型配置已更新', 'Model settings updated'))}
        />
      )}
    </main>
  );
}
