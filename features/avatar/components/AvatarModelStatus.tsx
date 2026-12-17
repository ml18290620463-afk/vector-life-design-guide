import type { DiaryEntry } from '../../../types';
import { useAvatarLanguage } from '../../../hooks/useSharedLanguage';
import type { HostedModelStatus } from '../api/avatarModel';

export function AvatarModelStatus({
  hasLocalModel,
  hostedModelStatus,
  onRetryModelCheck,
  onOpenSettings,
  emptyConversation = false,
}: {
  entries?: DiaryEntry[];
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
  const retry = hostedModelStatus === 'unreachable' && onRetryModelCheck;
  return (
    <section className="avatar-local-records">
      <p role="status">
        {hostedModelStatus === 'unreachable' ? (
          <>
            {t('本机尚未连接模型', 'No model on this device')}
            <br />
            {t('暂时无法确认服务端模型状态', 'Could not verify the server connection.')}
          </>
        ) : (
          t('本机尚未连接模型，连接后即可对话', 'Connect a model on this device to start chatting.')
        )}
      </p>
      <button
        type="button"
        className="avatar-local-records__cta"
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
