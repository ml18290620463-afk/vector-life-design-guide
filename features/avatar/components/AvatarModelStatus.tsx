import { canAIReadEntry } from '../../../services/aiEntryAccess';
import type { DiaryEntry } from '../../../types';
import { useAvatarLanguage } from '../../../hooks/useSharedLanguage';
import type { HostedModelStatus } from '../api/avatarModel';

export function AvatarModelStatus({
  entries,
  onLocalQuestion,
  hasLocalModel,
  hostedModelStatus,
  onRetryModelCheck,
  onOpenSettings,
  emptyConversation = false,
}: {
  entries?: DiaryEntry[];
  onLocalQuestion?: (question: string) => void;
  onSelectEntry?: (id: string) => void;
  hasLocalModel: boolean;
  hostedModelStatus?: HostedModelStatus;
  onRetryModelCheck?: () => void;
  onOpenSettings: () => void;
  emptyConversation?: boolean;
}) {
  const { t } = useAvatarLanguage();
  if (hasLocalModel || hostedModelStatus === 'available') {
    return emptyConversation ? (
      <p className="avatar-conversation-invitation">
        {t('最近，有什么事让你反复想起？', 'What’s been on your mind lately?')}
      </p>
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
  if (canLookUp && !emptyConversation) return null;
  const retry = hostedModelStatus === 'unreachable' && onRetryModelCheck;
  return (
    <section className="avatar-local-records">
      {canLookUp && (
        <>
          <p>{t('仅在本机查找已授权的记录', 'Search authorized entries on this device')}</p>
          <button
            type="button"
            className="avatar-local-records__cta"
            onClick={() => onLocalQuestion?.(question)}
          >
            {question}
          </button>
        </>
      )}
      {!canLookUp && (
        <p role="status">
          {t('本机尚未连接模型', 'No model on this device')}
          {hostedModelStatus === 'unreachable' && (
            <>
              <br />
              {t('暂时无法确认服务端模型状态', 'Could not verify the server connection.')}
            </>
          )}
        </p>
      )}
      <button
        type="button"
        className={canLookUp ? '' : 'avatar-local-records__cta'}
        onClick={retry || onOpenSettings}
      >
        {retry
          ? t('重试连接检查', 'Retry connection check')
          : t('分身模型设置', 'Avatar model settings')}
      </button>
      {retry && (
        <button type="button" onClick={onOpenSettings}>
          {t('分身模型设置', 'Avatar model settings')}
        </button>
      )}
    </section>
  );
}
