import { AvatarModelStatus } from './AvatarModelStatus';
import { isLocalAvatarOnly } from '../api/avatarModel';
import type { DiaryEntry } from '../../../types';
import type { Reading } from '../../../services/avatarReadings';
import { AvatarReadingEvidence } from './AvatarReadingEvidence';
import { AvatarReadingList } from './AvatarReadingList';
import React, { type RefObject } from 'react';
import { ArrowLeft, Settings, X } from 'lucide-react';
import { SilkSegmentedTabs } from '../../../components/silk/SilkSegmentedTabs';
import { SilkFocusIsland } from '../../../components/silk/SilkFocusIsland';
import { SilkButton } from '../../../components/silk/SilkButton';
import type { AvatarLaunchContext, AvatarMemoryFacet, AvatarMemoryNature } from '../types';
import type { AvatarRecallMemory, AvatarStructuredInsight } from '../state/avatarInsightRules';
import type { ChatMessage, AvatarMemoryCandidateSummary } from '../../../types/avatarChat';
import { AvatarMemoryConfirm } from './AvatarMemoryConfirm';
import { AvatarMemoryLibrary } from './AvatarMemoryLibrary';
import { AvatarChatMessage } from './AvatarChatMessage';
import { useAvatarLanguage } from '../../../hooks/useSharedLanguage';
import { MODE_COPY, EN_MODE_COPY } from './avatarModeCopy';
import { AvatarReliabilityAssistant } from './AvatarReliabilityAssistant';
import type { AvatarReliabilityTask } from '../state/avatarReliabilityTasks';

interface AvatarChatSurfaceProps {
  readings?: Reading[];
  focusedReading?: Reading;
  getReadingEvidence?: () => Reading | undefined;
  onAskReading?: (reading: Reading) => void;
  onCloseReading?: () => void;
  onUndoInsight?: () => void;
  onDismissInsight?: (reading: Reading) => void;
  sourceReview?: React.ReactNode;
  organizeControls?: React.ReactNode;
  pendingReviewCount?: number;
  inboxProposals?: import('../../../services/avatarReviewInbox').AvatarReviewProposal[];
  onConfirmInboxProposal?: (
    proposalId: string,
    aiVisible: boolean,
    confirmedRevision?: { previousObjectId: string; reason: string },
  ) => Promise<{ becameConfirmed: boolean }>;
  onRejectInboxProposal?: (proposalId: string) => Promise<void>;
  onDiscussMemory?: (memory: import('../types').CognitiveObject) => void;
  pastEntries?: DiaryEntry[];
  focusedObjectText?: string;
  graph: Parameters<typeof AvatarMemoryLibrary>[0]['graph'];
  onReviseMemory: Parameters<typeof AvatarMemoryLibrary>[0]['onRevise'];
  candidateSummary: AvatarMemoryCandidateSummary | null;
  chatError?: string;
  hasLocalModel: boolean;
  hostedModelStatus?: import('../api/avatarModel').HostedModelStatus;
  onRetryModelCheck?: () => void;
  chatListRef: RefObject<HTMLElement | null>;
  hiddenMessageCount: number;
  chatPending: boolean;
  companionSaving: boolean;
  general: boolean;
  generating: boolean;
  input: string;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  launchContext: AvatarLaunchContext;
  libraryView: 'chat' | 'library' | 'insights' | 'changes';
  memoryFacets: AvatarMemoryFacet[] | null;
  memoryNature: AvatarMemoryNature;
  candidateKind?: React.ComponentProps<typeof AvatarMemoryConfirm>['candidateKind'];
  candidateCategory?: React.ComponentProps<typeof AvatarMemoryConfirm>['categoryOverride'];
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
    aiVisibility?: 'private' | 'allowed',
  ) => Promise<void>;
  onDismissMemory: () => void;
  onGenerateMemory: () => void;
  onMemoryTextChange: (text: string) => void;
  onSetLibraryView: (view: 'chat' | 'library' | 'insights' | 'changes') => void;
  onOpenSettings: () => void;
  onOpenModel?: () => void;
  onOpenFuture?: () => void;
  onShowEarlierMessages: () => void;
  onJumpToLatest: () => void;
  onRefreshKnowledge: () => void;
  onRetry?: () => void;
  onStopGeneration: () => void;
  streamDraft: string;
  onSelectEntry?: (entryId: string) => void;
  onSend: (question?: string) => void;
  onSubmitModeAction: () => void;
  showToast: (message: string) => void;
  showJumpToLatest: boolean;
  userMessageCount: number;
  validRecallMemories: AvatarRecallMemory[];
  liveInsight: AvatarStructuredInsight;
  reliabilityTask: AvatarReliabilityTask | null;
  onOpenDraft: () => void;
}

export const AvatarChatSurface: React.FC<AvatarChatSurfaceProps> = ({
  readings = [],
  focusedReading,
  getReadingEvidence,
  onAskReading,
  onCloseReading,
  onDismissInsight,
  onUndoInsight,
  sourceReview,
  organizeControls,
  pendingReviewCount = 0,
  inboxProposals = [],
  onConfirmInboxProposal,
  onRejectInboxProposal,
  onDiscussMemory,
  pastEntries,
  focusedObjectText,
  graph,
  onReviseMemory,
  candidateSummary,
  chatError,
  hasLocalModel,
  hostedModelStatus,
  onRetryModelCheck,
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
  onGenerateMemory,
  onMemoryTextChange,
  onSetLibraryView,
  onOpenSettings,
  onOpenModel,
  onOpenFuture,
  onShowEarlierMessages,
  onJumpToLatest,
  onRefreshKnowledge,
  onRetry,
  onStopGeneration,
  streamDraft,
  onSelectEntry,
  onSend,
  onSubmitModeAction,
  showToast,
  showJumpToLatest,
  userMessageCount,
  validRecallMemories,
  liveInsight,
  reliabilityTask,
  onOpenDraft,
}) => {
  const { language, t } = useAvatarLanguage();
  const readingId = focusedReading?.id;
  const canPreview = !!focusedReading && !!getReadingEvidence;
  const hasQuestion = !!input.trim();
  const evidenceId = React.useId();
  const [previewId, setPreviewId] = React.useState<string | null>(null);
  const showEvidence =
    libraryView === 'chat' && !!focusedReading && previewId === focusedReading.id;
  const evidenceLabel = showEvidence ? t('收起依据', 'Hide evidence') : t('查看依据', 'Evidence');
  React.useLayoutEffect(() => {
    setPreviewId(null);
    if (libraryView === 'chat' && readingId && !window.matchMedia?.('(pointer: coarse)').matches)
      inputRef.current?.focus({ preventScroll: true });
  }, [readingId, libraryView, inputRef]);
  const send = () => {
    if (chatPending || !input.trim()) return;
    setPreviewId(null);
    onSend();
  };
  const returning = React.useRef<string | null>(null);
  const backToReading = () => {
    if (!focusedReading) return;
    returning.current = focusedReading.id;
    onSetLibraryView(focusedReading.page);
  };
  const positions = React.useRef<Record<string, number>>({});
  const page = React.useRef<HTMLElement>(null);
  React.useLayoutEffect(() => {
    const body = page.current?.querySelector<HTMLElement>('.avatar-library');
    if (body) body.scrollTop = positions.current[libraryView] ?? 0;
    if (body && returning.current) {
      const target = Array.from(body.querySelectorAll<HTMLButtonElement>('[data-reading-id]')).find(
        (button) => button.dataset.readingId === returning.current,
      );
      target?.focus({ preventScroll: true });
      returning.current = null;
    }
  }, [libraryView]);
  const modeCopy = (language === 'en' ? EN_MODE_COPY : MODE_COPY)[launchContext.mode];
  React.useLayoutEffect(() => {
    const field = inputRef.current;
    if (!field || globalThis.CSS?.supports?.('field-sizing', 'content')) return;
    // Sending clears the controlled value without firing another input event.
    field.style.height = 'auto';
    if (input) field.style.height = field.scrollHeight + 'px';
  }, [input, inputRef, libraryView]);
  return (
    <main
      ref={page}
      onScrollCapture={(event) => {
        const element = event.target as HTMLElement;
        if (element.classList.contains('avatar-library'))
          positions.current[libraryView] = element.scrollTop;
      }}
      className={`now-page now-chat-page ${general ? 'avatar-guide-page' : ''}`}
      data-testid="avatar-assist-page"
      data-navigation-level={
        !general || (libraryView === 'chat' && focusedReading) ? 'detail' : undefined
      }
    >
      {general ? (
        <header className="avatar-page-controls">
          <div className="avatar-page-controls__left">
            <SilkSegmentedTabs
              className="avatar-navigation"
              label={t('记忆分身导航')}
              value={libraryView}
              tabs={
                [
                  { id: 'chat', label: t('对话', 'Chat') },
                  {
                    id: 'library',
                    label: t('认识自己', 'Know myself'),
                    badge:
                      pendingReviewCount > 0 ? (
                        <span
                          className="avatar-memory-blue-dot"
                          data-testid="avatar-pending-dot"
                          aria-hidden="true"
                        />
                      ) : undefined,
                  },
                  { id: 'insights', label: t('自我洞察', 'Insights') },
                  { id: 'changes', label: t('我的变化', 'Changes') },
                ] as const
              }
              onChange={onSetLibraryView}
            />
          </div>
          <button
            type="button"
            className="now-icon-button avatar-gear"
            aria-label={t('设置', 'Settings')}
            onClick={onOpenSettings}
          >
            <Settings size={18} strokeWidth={1.6} aria-hidden="true" />
          </button>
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
      {general && (libraryView === 'insights' || libraryView === 'changes') && (
        <section
          className="avatar-library"
          key={libraryView}
          aria-label={
            libraryView === 'insights' ? t('自我洞察', 'Insights') : t('我的变化', 'Changes')
          }
        >
          <AvatarReadingList
            rows={readings.filter((r) => r.page === libraryView)}
            onAsk={onAskReading}
            empty={
              libraryView === 'insights'
                ? onUndoInsight
                  ? t('已隐藏这条洞察。', 'Insight hidden.')
                  : t('暂时没有足够的依据形成洞察。', 'Not enough evidence for an insight yet.')
                : t(
                    '还没有足够的相似经历可比较。',
                    'Not enough similar experiences to compare yet.',
                  )
            }
          />
          {libraryView === 'insights' && onUndoInsight && (
            <button type="button" className="avatar-reading-undo" onClick={onUndoInsight}>
              {t('撤销不认同', 'Undo disagreement')}
            </button>
          )}
        </section>
      )}
      {general && libraryView === 'library' && (
        <AvatarMemoryLibrary
          key={libraryView}
          readings={readings.filter((r) => r.page === 'library')}
          onAsk={onAskReading}
          graph={graph}
          inboxProposals={inboxProposals}
          onConfirmInboxProposal={onConfirmInboxProposal}
          onRejectInboxProposal={onRejectInboxProposal}
          onDiscussMemory={onDiscussMemory}
          onRevise={onReviseMemory}
          entries={pastEntries}
          onRefresh={onRefreshKnowledge}
          showToast={showToast}
          onAdd={onAddMemory}
          onSelectEntry={onSelectEntry}
        />
      )}
      <div
        className="avatar-chat-content"
        role="presentation"
        onKeyDown={(event) => {
          if (
            !focusedReading ||
            event.key !== 'Escape' ||
            event.defaultPrevented ||
            event.nativeEvent.isComposing ||
            event.keyCode === 229
          )
            return;
          event.preventDefault();
          event.stopPropagation();
          if (!showEvidence) return backToReading();
          setPreviewId(null);
          if (event.target !== inputRef.current)
            page.current
              ?.querySelector<HTMLButtonElement>('.avatar-evidence-toggle')
              ?.focus({ preventScroll: true });
        }}
        hidden={libraryView !== 'chat'}
      >
        {showEvidence && (
          <AvatarReadingEvidence
            id={evidenceId}
            reading={getReadingEvidence?.()}
            onSelectEntry={onSelectEntry}
          />
        )}
        <section
          hidden={showEvidence}
          ref={chatListRef}
          className="now-chat-list"
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- A scrollable message log needs keyboard access even when it has no buttons.
          tabIndex={0}
          aria-label={t('对话记录')}
          aria-live="polite"
        >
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
              launchContext={launchContext}
              onSelectEntry={onSelectEntry}
              onOpenFuture={onOpenFuture}
            />
          ))}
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
              onOpenDraft={onOpenDraft}
              showToast={showToast}
            />
          )}
          {generating && <div className="now-chat-bubble">{t('正在整理…')}</div>}
          {chatPending && (
            <div role="status">
              <span>{t('分身正在回复…')}</span>
              <button type="button" onClick={onStopGeneration}>
                {t('停止生成', 'Stop generating')}
              </button>
            </div>
          )}
          {chatError && (
            <div role="alert" className="avatar-chat-alert">
              <p>{chatError}</p>
              {onRetry && (
                <div className="avatar-chat-alert__actions">
                  <button
                    type="button"
                    className="avatar-chat-alert__secondary"
                    disabled={chatPending}
                    onClick={onOpenModel ?? onOpenSettings}
                  >
                    {t('检查模型接入')}
                  </button>
                  <button
                    type="button"
                    className="avatar-chat-alert__primary"
                    disabled={chatPending}
                    onClick={onRetry}
                  >
                    {t('重试回复')}
                  </button>
                </div>
              )}
            </div>
          )}
          {!chatError && (
            <AvatarModelStatus
              hasSettingsMenu={general}
              onLocalQuestion={onSend}
              emptyConversation={
                general &&
                !focusedReading &&
                !visibleMessages.length &&
                !streamDraft &&
                !chatPending &&
                !generating &&
                !reliabilityTask &&
                !input.trim()
              }
              entries={pastEntries}
              onSelectEntry={onSelectEntry}
              hasLocalModel={hasLocalModel}
              hostedModelStatus={hostedModelStatus}
              onRetryModelCheck={onRetryModelCheck}
              onOpenSettings={onOpenModel ?? onOpenSettings}
            />
          )}
        </section>
        {!showEvidence && showJumpToLatest && (
          <button
            type="button"
            className="avatar-jump-latest"
            onClick={onJumpToLatest}
            aria-label={t('回到最新消息')}
          >
            {t('回到最新')}
          </button>
        )}
        {(sourceReview || organizeControls) && (
          <div className="avatar-input-meta-bar">
            {sourceReview}
            {organizeControls}
          </div>
        )}
        {focusedReading && (
          <div className="avatar-reading-context">
            <button
              type="button"
              onClick={backToReading}
              aria-label={t('返回原文', 'Back to reading')}
            >
              <ArrowLeft size={16} />
            </button>
            <span>{focusedReading.text}</span>
            {focusedReading.page === 'insights' && (
              <button type="button" onClick={() => onDismissInsight?.(focusedReading)}>
                {t('不认同', 'Disagree')}
              </button>
            )}
            <button
              type="button"
              aria-label={t('移除上下文', 'Clear context')}
              onClick={onCloseReading}
            >
              <X size={16} />
            </button>
          </div>
        )}
        <SilkFocusIsland className="now-chat-input">
          <textarea
            ref={inputRef}
            className="avatar-chat-textarea"
            rows={1}
            value={input}
            onChange={(event) => onChangeInput(event.target.value)}
            aria-label={t('对话内容')}
            onKeyDown={(event) => {
              if (
                event.key === 'Enter' &&
                !event.shiftKey &&
                !event.nativeEvent.isComposing &&
                event.keyCode !== 229
              ) {
                event.preventDefault();
                send();
              }
            }}
            placeholder={
              showEvidence
                ? t('继续追问', 'Ask a question')
                : focusedReading
                  ? t('问问这条判断的依据', 'Ask about the evidence for this observation')
                  : !general
                    ? modeCopy.placeholder
                    : hasLocalModel || hostedModelStatus === 'available'
                      ? t('直接说，我在听')
                      : t('查找已授权的记录', 'Search authorized entries')
            }
          />
          {canPreview && (
            <SilkButton
              type="button"
              className="avatar-evidence-toggle"
              variant={hasQuestion ? 'ghost' : 'primary'}
              aria-label={evidenceLabel}
              aria-expanded={showEvidence}
              aria-controls={showEvidence ? evidenceId : undefined}
              onClick={() => setPreviewId(showEvidence ? null : focusedReading.id)}
            >
              {hasQuestion
                ? showEvidence
                  ? t('收起', 'Hide')
                  : t('依据', 'Evidence')
                : evidenceLabel}
            </SilkButton>
          )}
          {(!canPreview || hasQuestion) && (
            <SilkButton type="button" onClick={send} disabled={!hasQuestion || chatPending}>
              {t('发送')}
            </SilkButton>
          )}
          {!general && !isLocalAvatarOnly() && (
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
          candidatePosition={candidatePosition}
          candidateTotal={candidateTotal}
          replacementStatement={replacementStatement}
          tags={candidateSummary.event_tags}
          facets={memoryFacets ?? []}
          onTextChange={onMemoryTextChange}
          onCancel={onDismissMemory}
          onConfirm={onConfirmMemory}
          sending={companionSaving}
        />
      )}
    </main>
  );
};
