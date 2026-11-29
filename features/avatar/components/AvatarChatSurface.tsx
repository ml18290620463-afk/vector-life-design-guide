import type { DiaryEntry } from '../../../types';
import React, { type Dispatch, type RefObject, type SetStateAction } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import { SilkSegmentedTabs } from '../../../components/silk/SilkSegmentedTabs';
import { SilkFocusIsland } from '../../../components/silk/SilkFocusIsland';
import { SilkButton } from '../../../components/silk/SilkButton';
import type {
  AvatarLaunchContext,
  AvatarMemoryFacet,
  AvatarMemoryNature,
  AvatarMemorySourceRef,
} from '../types';
import type { AvatarRecallMemory, AvatarStructuredInsight } from '../../now/state/nowRules';
import type { ChatMessage, NowDraft, RecordPreviewPayload } from '../../now/types/now';
import { AvatarMemoryConfirm } from './AvatarMemoryConfirm';
import { AvatarMemoryLibrary } from './AvatarMemoryLibrary';
import { AvatarChatMessage } from './AvatarChatMessage';
import { useAvatarLanguage } from '../../../hooks/useSharedLanguage';
import { MODE_COPY, EN_MODE_COPY } from './avatarModeCopy';
import { AvatarReliabilityAssistant } from './AvatarReliabilityAssistant';
import type { AvatarReliabilityTask } from '../state/avatarReliabilityTasks';

interface AvatarChatSurfaceProps {
  sourceReview?: React.ReactNode;
  pastEntries?: DiaryEntry[];
  focusedObjectText?: string;
  graph: Parameters<typeof AvatarMemoryLibrary>[0]['graph'];
  onReviseMemory: Parameters<typeof AvatarMemoryLibrary>[0]['onRevise'];
  candidateSummary: RecordPreviewPayload | null;
  chatError: string;
  hasLocalModel: boolean;
  semanticRecallEnabled: boolean;
  semanticRecallStatus: 'idle' | 'loading' | 'ready' | 'failed';
  onToggleSemanticRecall: (enabled: boolean) => void;
  chatListRef: RefObject<HTMLElement | null>;
  hiddenMessageCount: number;
  chatPending: boolean;
  companionSaving: boolean;
  general: boolean;
  generating: boolean;
  input: string;
  inputRef: RefObject<HTMLInputElement | null>;
  launchContext: AvatarLaunchContext;
  libraryView: 'chat' | 'library';
  memoryFacets: AvatarMemoryFacet[] | null;
  memoryNature: AvatarMemoryNature;
  candidateKind?: React.ComponentProps<typeof AvatarMemoryConfirm>['candidateKind'];
  candidateCategory?: React.ComponentProps<typeof AvatarMemoryConfirm>['categoryOverride'];
  candidateSourceCount?: number;
  candidateSourceRefs?: AvatarMemorySourceRef[];
  candidatePosition?: number;
  candidateTotal?: number;
  replacementStatement?: string | null;
  visibleMessages: ChatMessage[];
  mobileShell: boolean;
  onAddMemory: () => void;
  onBack: () => void;
  onChangeInput: (value: string) => void;
  onConfirmMemory: (
    tags: string[],
    category: Parameters<React.ComponentProps<typeof AvatarMemoryConfirm>['onConfirm']>[1],
    nature: AvatarMemoryNature,
    directionKind?: 'vision' | 'goal' | 'action',
  ) => Promise<void>;
  onDismissMemory: () => void;
  onEditTags: () => void;
  onGenerateMemory: () => void;
  onMemoryTextChange: (text: string) => void;
  onSetLibraryView: (view: 'chat' | 'library') => void;
  onOpenSettings: () => void;
  onOpenFuture?: () => void;
  onShowEarlierMessages: () => void;
  onJumpToLatest: () => void;
  onRefreshKnowledge: () => void;
  onRetry: () => void;
  onStopGeneration: () => void;
  streamDraft: string;
  onSelectEntry?: (entryId: string) => void;
  onSend: () => void;
  onSendPreview: (payload: RecordPreviewPayload) => void;
  onSetPreview: (payload: RecordPreviewPayload | null) => void;
  onSubmitModeAction: () => void;
  preview: RecordPreviewPayload | null;
  sending: boolean;
  setChatError: Dispatch<SetStateAction<string>>;
  showToast: (message: string) => void;
  showJumpToLatest: boolean;
  userMessageCount: number;
  validRecallMemories: AvatarRecallMemory[];
  liveInsight: AvatarStructuredInsight;
  reliabilityTask: AvatarReliabilityTask | null;
  onOpenDraft: () => void;
  draft: NowDraft;
}

export const AvatarChatSurface: React.FC<AvatarChatSurfaceProps> = ({
  sourceReview,
  pastEntries,
  focusedObjectText,
  graph,
  onReviseMemory,
  candidateSummary,
  chatError,
  hasLocalModel,
  semanticRecallEnabled,
  semanticRecallStatus,
  onToggleSemanticRecall,
  chatListRef,
  hiddenMessageCount,
  chatPending,
  companionSaving,
  general,
  generating,
  input,
  inputRef,
  launchContext,
  libraryView,
  memoryFacets,
  memoryNature,
  candidateKind,
  candidateCategory,
  candidateSourceCount,
  candidateSourceRefs,
  candidatePosition,
  candidateTotal,
  replacementStatement,
  visibleMessages,
  mobileShell,
  onAddMemory,
  onBack,
  onChangeInput,
  onConfirmMemory,
  onDismissMemory,
  onEditTags,
  onGenerateMemory,
  onMemoryTextChange,
  onSetLibraryView,
  onOpenSettings,
  onOpenFuture,
  onShowEarlierMessages,
  onJumpToLatest,
  onRefreshKnowledge,
  onRetry,
  onStopGeneration,
  streamDraft,
  onSelectEntry,
  onSend,
  onSendPreview,
  onSetPreview,
  onSubmitModeAction,
  preview,
  sending,
  setChatError,
  showToast,
  showJumpToLatest,
  userMessageCount,
  validRecallMemories,
  liveInsight,
  reliabilityTask,
  onOpenDraft,
  draft,
}) => {
  const { language, t } = useAvatarLanguage();
  const modeCopy = (language === 'en' ? EN_MODE_COPY : MODE_COPY)[launchContext.mode];
  return (
    <main
      className={`now-page now-chat-page ${general ? 'avatar-guide-page' : ''}`}
      data-testid="avatar-assist-page"
    >
      {general ? (
        <header className="avatar-page-controls">
          <div className="avatar-page-controls__left">
            <button
              type="button"
              className="now-icon-button"
              onClick={() => (libraryView !== 'chat' ? onSetLibraryView('chat') : onBack())}
              aria-label={libraryView !== 'chat' ? t('返回聊天') : t('返回')}
            >
              <ArrowLeft size={20} />
            </button>
            <SilkSegmentedTabs
              className="avatar-section-tabs"
              label={t('记忆分身导航')}
              value={libraryView}
              tabs={
                [
                  { id: 'chat', label: t('对话') },
                  { id: 'library', label: t('记忆档案') },
                  { id: 'settings', label: t('设置与备份') },
                ] as const
              }
              onChange={(view) => (view === 'settings' ? onOpenSettings() : onSetLibraryView(view))}
            />
          </div>
        </header>
      ) : (
        <header className="now-header">
          <button type="button" className="now-icon-button" onClick={onBack} aria-label={t('返回')}>
            <ArrowLeft size={20} />
          </button>
          <div className="now-time">{modeCopy.title}</div>
          {!mobileShell ? (
            <button
              type="button"
              className="now-icon-button"
              onClick={onBack}
              aria-label={t('关闭')}
            >
              <X size={20} />
            </button>
          ) : (
            <span className="now-header__badge">{t('协助')}</span>
          )}
        </header>
      )}
      {!general && (
        <section className="now-avatar-mode-intro">
          <div>
            <span>VECTOR</span>
            <p>
              {focusedObjectText
                ? `${t('当前讨论', 'Discussing')}: ${focusedObjectText}`
                : modeCopy.title}
            </p>
            <small>{modeCopy.description}</small>
          </div>
        </section>
      )}
      {general && libraryView !== 'chat' && (
        <AvatarMemoryLibrary
          graph={graph}
          onRevise={onReviseMemory}
          entries={pastEntries}
          onRefresh={onRefreshKnowledge}
          showToast={showToast}
          onAdd={onAddMemory}
          onSelectEntry={onSelectEntry}
        />
      )}
      <div className="avatar-chat-content" hidden={libraryView !== 'chat'}>
        <section
          ref={chatListRef}
          className="now-chat-list"
          aria-label={t('对话记录')}
          aria-live="polite"
        >
          {sourceReview}
          {hiddenMessageCount > 0 && (
            <button type="button" className="avatar-load-earlier" onClick={onShowEarlierMessages}>
              {t('查看更早消息', 'Earlier messages')} ({hiddenMessageCount})
            </button>
          )}
          {visibleMessages.map((message) => (
            <AvatarChatMessage
              key={message.id}
              message={message}
              pastEntries={pastEntries}
              preview={preview}
              sending={sending}
              launchContext={launchContext}
              onSelectEntry={onSelectEntry}
              onSetPreview={onSetPreview}
              onEditTags={onEditTags}
              onSendPreview={onSendPreview}
              onOpenFuture={onOpenFuture}
            />
          ))}
        {!hasLocalModel && <section role="status">
          <span>{t('本机尚未连接模型，可继续查看本地记忆和记录。', 'No model is configured on this device. Your local memories and records remain available.')}</span>{' '}
          <button type="button" onClick={onOpenSettings}>{t('分身模型设置', 'Avatar model settings')}</button>
        </section>}
        {general && <details className="avatar-semantic-recall">
          <summary>{t('本地语义检索', 'Local semantic search')}</summary>
          <label>
            <input type="checkbox" checked={semanticRecallEnabled} onChange={(event) => onToggleSemanticRecall(event.target.checked)} />
            {t('启用本地语义检索', 'Enable local semantic search')}
          </label>
          <small>{t('首次需下载约 37 MB，下载后离线可用；模型针对中文优化，英文优先使用关键词检索。', 'First use downloads about 37 MB; then it works offline. The model is optimized for Chinese; prefer keyword search for English.')}</small>
          {semanticRecallStatus === 'loading' && <small role="status">{t('正在加载本地语义模型（最多等待 15 秒）…', 'Loading local semantic model (up to 15 seconds)…')}</small>}
          {semanticRecallStatus === 'ready' && <small role="status">{t('本地语义检索已就绪。', 'Local semantic search is ready.')}</small>}
          {semanticRecallStatus === 'failed' && <small role="status">{t('语义检索暂不可用，已改用关键词检索。', 'Semantic search is unavailable; using keyword search.')}</small>}
        </details>}
          {streamDraft && (
            <div className="now-chat-bubble" aria-live="polite" data-testid="avatar-stream-draft">
              {streamDraft}
              <span className="avatar-stream-cursor" aria-hidden="true">
                ▍
              </span>
            </div>
          )}
          {general && reliabilityTask && reliabilityTask !== 'backup' && (
            <AvatarReliabilityAssistant
              task={reliabilityTask}
              draft={draft}
              onOpenDraft={onOpenDraft}
              showToast={showToast}
            />
          )}
          {generating && <div className="now-chat-bubble">{t('正在整理…')}</div>}
        </section>
        {showJumpToLatest && (
          <button
            type="button"
            className="avatar-jump-latest"
            onClick={onJumpToLatest}
            aria-label={t('回到最新消息')}
          >
            {t('回到最新')}
          </button>
        )}
        {chatPending && (
          <div role="status">
            <span>{t('分身正在回复…')}</span>
            <button type="button" onClick={onStopGeneration}>
              {t('停止生成', 'Stop generating')}
            </button>
          </div>
        )}
        {chatError && (
          <div role="alert">
            <p>{chatError}</p>
            <p>
              {t(
                '你的原始提问和已生成内容仍在对话记录中，可以重试。',
                'Your question and any generated text remain in the conversation. You can retry.',
              )}
            </p>
            <button type="button" disabled={chatPending} onClick={onOpenSettings}>
              {t('检查模型接入')}
            </button>
            <button type="button" disabled={chatPending} onClick={onRetry}>
              {t('重试回复')}
            </button>
          </div>
        )}
        <SilkFocusIsland className="now-chat-input">
          <input
            ref={inputRef}
            value={input}
            onChange={(event) => onChangeInput(event.target.value)}
            aria-label={t('对话内容')}
            onKeyDown={(event) =>
              event.key === 'Enter' && !event.nativeEvent.isComposing && onSend()
            }
            placeholder={general ? t('直接说，我在听') : modeCopy.placeholder}
          />
          <SilkButton type="button" onClick={onSend} disabled={!input.trim() || chatPending}>
            {t('发送')}
          </SilkButton>
          {general && (
            <SilkButton
              variant="secondary"
              type="button"
              onClick={onGenerateMemory}
              disabled={generating || chatPending || userMessageCount === 0}
            >
              {t('提炼记忆')}
            </SilkButton>
          )}
          {!general && (
            <SilkButton
              type="button"
              variant="secondary"
              onClick={onSubmitModeAction}
              disabled={generating}
            >
              {modeCopy.action}
            </SilkButton>
          )}
        </SilkFocusIsland>
      </div>
      {general && candidateSummary && (
        <AvatarMemoryConfirm
          text={candidateSummary.text}
          nature={memoryNature}
          candidateKind={candidateKind}
          categoryOverride={candidateCategory}
          sourceCount={candidateSourceCount}
          sourceRefs={candidateSourceRefs}
          candidatePosition={candidatePosition}
          candidateTotal={candidateTotal}
          replacementStatement={replacementStatement}
          tags={candidateSummary.event_tags}
          facets={memoryFacets ?? []}
          onTextChange={onMemoryTextChange}
          onCancel={onDismissMemory}
          onConfirm={onConfirmMemory}
          sending={sending || companionSaving}
        />
      )}
    </main>
  );
};
