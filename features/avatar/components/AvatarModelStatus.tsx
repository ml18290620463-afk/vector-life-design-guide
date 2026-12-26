import { ChevronDown } from 'lucide-react';
import { SilkIllustration } from '../../../components/silk/SilkIllustration';
import { canAIReadEntry } from '../../../services/aiEntryAccess';
import type { DiaryEntry } from '../../../types';
import { useAvatarLanguage } from '../../../hooks/useSharedLanguage';
import { isLocalAvatarOnly, type HostedModelStatus } from '../api/avatarModel';

export function AvatarModelStatus({
  entries,
  onLocalQuestion,
  hasLocalModel,
  hostedModelStatus,
  onRetryModelCheck,
  onOpenSettings,
  hasSettingsMenu = false,
  emptyConversation = false,
}: {
  entries?: DiaryEntry[];
  onLocalQuestion?: (question: string) => void;
  onSelectEntry?: (id: string) => void;
  hasLocalModel: boolean;
  hostedModelStatus?: HostedModelStatus;
  onRetryModelCheck?: () => void;
  onOpenSettings: () => void;
  hasSettingsMenu?: boolean;
  emptyConversation?: boolean;
}) {
  const { t } = useAvatarLanguage();
  const invitation = t('从另一个角度，看见自己。', 'See yourself from another angle.');
  if (hasLocalModel || hostedModelStatus === 'available') {
    return emptyConversation ? (
      <div className="avatar-conversation-invitation">
        <SilkIllustration shape="avatar" className="avatar-signal" />
        {invitation}
      </div>
    ) : null;
  }
  if (hostedModelStatus === 'unknown') {
    return (
      <p role="status" className="avatar-conversation-invitation">
        {t('正在检查模型连接…', 'Checking the model connection…')}
      </p>
    );
  }
  const canLookUp =
    onLocalQuestion &&
    entries?.some((entry) => canAIReadEntry(entry) && entry.createdAt <= Date.now());
  const question = t('我最近记录了什么？', 'What did I last record?');
  if ((canLookUp || isLocalAvatarOnly()) && !emptyConversation) return null;
  const retry = hostedModelStatus === 'unreachable' && onRetryModelCheck;
  // Once a conversation starts, the gear owns setup. Keep recovery actions in context.
  if (hasSettingsMenu && !emptyConversation && hostedModelStatus !== 'unreachable') return null;
  return (
    <section className="avatar-local-records">
      {emptyConversation && <SilkIllustration shape="avatar" className="avatar-signal" />}
      {emptyConversation && <p className="avatar-local-intro">{invitation}</p>}
      {emptyConversation && !canLookUp && onLocalQuestion && (
        <details>
          <summary>
            {t('如何查找本机记录？', 'How do I search on this device?')}
            <ChevronDown size={14} aria-hidden />
          </summary>
          <p>
            {t(
              '用关键词查找已授权记录的正文、标签和补充。',
              'Search authorized entries, tags and supplements by keyword.',
            )}
          </p>
        </details>
      )}
      {canLookUp && (
        <>
          <p className="avatar-local-processing">
            {t('本机查找 · 仅限已授权记录', 'On this device · Authorized entries only')}
          </p>
          <button
            type="button"
            className="avatar-local-records__cta"
            onClick={() => onLocalQuestion?.(question)}
          >
            {question}
          </button>
        </>
      )}
      {!canLookUp && hostedModelStatus === 'unreachable' && (
        <p role="status">{t('暂时无法连接模型服务', 'Could not verify the server connection.')}</p>
      )}
      {!isLocalAvatarOnly() && (retry || emptyConversation || !hasSettingsMenu) && (
        <button
          type="button"
          className={retry && !canLookUp ? 'avatar-local-records__cta' : 'avatar-model-link'}
          onClick={retry || onOpenSettings}
        >
          {retry
            ? t('重试连接检查', 'Retry connection check')
            : t('分身模型设置', 'Avatar model settings')}
        </button>
      )}
      {!isLocalAvatarOnly() && retry && !hasSettingsMenu && (
        <button type="button" onClick={onOpenSettings}>
          {t('分身模型设置', 'Avatar model settings')}
        </button>
      )}
    </section>
  );
}
