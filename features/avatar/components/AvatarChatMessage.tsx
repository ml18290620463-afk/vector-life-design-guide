import React from 'react';
import type { DiaryEntry } from '../../../types';
import type { AvatarLaunchContext } from '../types';
import type { ChatMessage } from '../../../types/avatarChat';
import { formatAvatarReply } from '../state/avatarReplyFormat';
import { canAIReadEntry } from '../../../services/aiPrivacy';
import { useAvatarLanguage } from '../../../hooks/useSharedLanguage';
import { AvatarGrowthDraftCard } from './AvatarGrowthDraftCard';
import { isLocalAvatarOnly } from '../api/avatarModel';

export const AvatarChatMessage = React.memo(function AvatarChatMessage({
  message,
  pastEntries,
  launchContext,
  onSelectEntry,
  onOpenFuture,
}: {
  message: ChatMessage;
  pastEntries?: DiaryEntry[];
  launchContext: AvatarLaunchContext;
  onSelectEntry?: (entryId: string) => void;
  onOpenFuture?: () => void;
}) {
  const { language, t } = useAvatarLanguage();
  const [sourceLimit, setSourceLimit] = React.useState(5);
  if (message.type === 'record_preview') return null;
  const single =
    message.references?.length === 1 && onSelectEntry
      ? pastEntries?.find((e) => e.id === message.references?.[0].entryId && canAIReadEntry(e))
      : undefined;
  const manifest = message.role === 'assistant' ? message.modelAssistance?.manifest : undefined;
  return (
    <div className={`now-chat-bubble ${message.role === 'user' ? 'is-user' : ''}`}>
      <div>
        {message.role === 'assistant' ? formatAvatarReply(message.content) : message.content}
      </div>
      {message.role === 'assistant' &&
        launchContext.mode === 'review' &&
        message.modelAssistance && (
          <AvatarGrowthDraftCard suggestion={message.content} onOpenFuture={onOpenFuture} />
        )}
      {manifest &&
        manifest.matchedCount > 0 &&
        (single ? (
          <button
            className="avatar-direct-source"
            type="button"
            onClick={() => onSelectEntry?.(single.id)}
          >
            {t('查看经历', 'View sources')} ›
          </button>
        ) : (
          <details className="avatar-message-references">
            <summary>
              {t('参考依据', 'Reference basis')} · {manifest.matchedCount}
            </summary>
            <p>
              {t('关于我', 'About me')} {manifest.breakdown.aboutMeCount} ·{' '}
              {t('我的认识', 'My understanding')} {manifest.breakdown.understandingCount} ·{' '}
              {t('原始记录', 'Original records')} {manifest.breakdown.rawRecordCount}
            </p>
            <p>
              {t('检索标签', 'Searched tags')}:{' '}
              {manifest.searchedTags.join(' / ') || t('全部标签', 'All tags')}
            </p>
            <p>
              {t('时间范围', 'Time range')}:{' '}
              {manifest.searchedTimeRange
                ? `${manifest.searchedTimeRange.from} – ${manifest.searchedTimeRange.to}`
                : t('可访问资料的全部时间', 'All accessible dates')}
            </p>
            {manifest.scopeTier === 'local_deterministic' && (
              <p>
                {t(
                  '仅在本地处理，未向模型发送资料',
                  'Processed locally. No data was sent to a model.',
                )}
              </p>
            )}
          </details>
        ))}
      {!isLocalAvatarOnly() &&
        manifest?.matchedCount === 0 &&
        manifest.scopeTier === 'local_deterministic' && (
          <p className="avatar-local-processing">
            {t('仅在本地处理，未向模型发送资料', 'Processed locally. No data was sent to a model.')}
          </p>
        )}
      {message.role === 'assistant' && message.references?.length ? (
        single ? (
          <button
            className="avatar-direct-source"
            type="button"
            onClick={() => onSelectEntry?.(single.id)}
          >
            {t('查看经历', 'View sources')} ›
          </button>
        ) : (
          <details className="avatar-message-references">
            <summary>
              {t('查看经历', 'View sources')} ({message.references.length})
            </summary>
            <ul>
              {message.references.slice(0, sourceLimit).map((reference, index) => {
                const entry = pastEntries?.find(
                  (item) => item.id === reference.entryId && canAIReadEntry(item),
                );
                return (
                  <li key={`${reference.entryId}:${index}`}>
                    {entry ? (
                      <>
                        {manifest?.scopeTier === 'local_deterministic' && reference.reason && (
                          <small>{reference.reason}</small>
                        )}
                        <button
                          type="button"
                          disabled={!onSelectEntry}
                          onClick={() => onSelectEntry?.(entry.id)}
                        >
                          {entry.title &&
                          !['Trace Record', 'Legacy Record', '原记录'].includes(entry.title)
                            ? entry.title
                            : t('原记录', 'Original entry')}
                        </button>
                        <time>
                          {new Date(
                            manifest?.scopeTier === 'local_deterministic'
                              ? reference.date
                              : entry.createdAt,
                          ).toLocaleDateString(language === 'en' ? 'en-US' : 'zh-CN')}
                        </time>
                        <p>{entry.content}</p>
                        {entry.supplements
                          ?.filter(
                            (supplement) =>
                              !supplement.isEncrypted && supplement.createdAt <= Date.now(),
                          )
                          .map((supplement) => (
                            <div key={supplement.id}>
                              <small>{t('补充', 'Supplement')}</small>
                              <p>{supplement.content}</p>
                            </div>
                          ))}
                      </>
                    ) : (
                      <p>
                        {t('来源已删除、锁定或不可访问', 'Source deleted, locked, or unavailable')}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
            {message.references.length > sourceLimit && (
              <button type="button" onClick={() => setSourceLimit((limit) => limit + 5)}>
                {t('查看更多经历', 'Show more sources')}
              </button>
            )}
          </details>
        )
      ) : null}
    </div>
  );
});
