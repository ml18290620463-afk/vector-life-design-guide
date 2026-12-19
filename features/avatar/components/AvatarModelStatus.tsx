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
  const invitation = t('从另一个角度，看见自己。', 'See yourself from another angle.');
  if (hasLocalModel || hostedModelStatus === 'available') {
    return emptyConversation ? (
      <p className="avatar-conversation-invitation">{invitation}</p>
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
      {emptyConversation && (
        <svg
          className="avatar-signal"
          width="88"
          height="54"
          viewBox="0 0 88 54"
          fill="none"
          aria-hidden="true"
        >
          <ellipse cx="44" cy="27" rx="39" ry="12" transform="rotate(-21 44 27)" stroke="#b0cbe2" />
          <ellipse cx="44" cy="27" rx="35" ry="10" transform="rotate(18 44 27)" stroke="#c9deef" />
          <path d="M44 14Q45 26 56 27Q45 28 44 40Q43 28 32 27Q43 26 44 14" fill="#557fa6" />
          <circle cx="65" cy="9" r="2.5" fill="#729dc3" />
        </svg>
      )}
      {emptyConversation && <p className="avatar-local-intro">{invitation}</p>}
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
        <>
          {emptyConversation && (
            <p>
              {t('已授权的记录可在本机查询', 'Authorized entries are searchable on this device')}
            </p>
          )}
          <p role="status">
            {t('本机尚未连接模型', 'No model on this device')}
            {hostedModelStatus === 'unreachable' && (
              <>
                <br />
                {t('暂时无法确认服务端模型状态', 'Could not verify the server connection.')}
              </>
            )}
          </p>
        </>
      )}
      <button
        type="button"
        className={retry ? 'avatar-local-records__cta' : 'avatar-model-link'}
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
