import {
  hasExcludedSourceInHistory,
  resolveGuidanceBudget,
} from '../../../services/avatarGuidancePolicy';
import {
  retrieveAvatarGuidanceContext,
  getFocusText,
  resolveAvatarQueryScope,
} from '../state/avatarGuidanceContext';


import { AVATAR_MODEL_CHANGED_EVENT, readAvatarModel } from '../api/avatarModel';




import React, { useEffect, useState } from 'react';
import {
  buildGuidanceSources,
} from '../../../services/avatarGuidance';






import {
  type AvatarOntologySnapshot,
} from '../../../services/avatarOntologyStore';


import { AvatarChatSurface } from './AvatarChatSurface';
import type { AvatarChatPageProps } from './avatarChatPageTypes';
import { useAvatarChatState } from './useAvatarChatState';
import { useAvatarChatActions } from './useAvatarChatActions';
import { useAvatarReviewInbox } from './useAvatarReviewInbox';
import { AvatarMemoryPanel } from './AvatarMemoryPanel';
import { buildAvatarMemoryReferences } from '../state/avatarMemoryReferences';
import { selfMemoryVoice } from '../../../services/avatarMemoryVoice';
export function AvatarChatRuntime(props: AvatarChatPageProps & { initialGraph: AvatarOntologySnapshot }) {
  const model = useAvatarChatState(props);
  const chatActions = useAvatarChatActions(model);
  const { pastEntries, principles, actions, future, onNavigateModule, mobileShell, onBack, onOpenSettings, showToast, launchContext, onSelectEntry, t, liveGraph, buildUserTextMessage, sessionId, input, setInput, chatPending, streamDraft, expandedScope, setExpandedScope, smallWindow, setSmallWindow, excludedSources, setExcludedSources, sendLatestOnly, setSendLatestOnly, libraryView, setLibraryView, chatError, setChatError, reliabilityTask, chatController, failedChat, general, refreshAvatarKnowledge, guidanceSources, inputRef, chatListRef, understanding, setUnderstanding, storedMessages, messages, userMessages, chatViewport, validRecallMemories, liveInsight, references } = model;
  const { formUnderstanding, continueRecall, sendMessage, memoryCapture, reviseMemory, requestReply } = chatActions;
  const [hasLocalModel, setHasLocalModel] = useState(() => Boolean(readAvatarModel()));
  useEffect(() => {
    const syncModel = () => setHasLocalModel(Boolean(readAvatarModel()));
    window.addEventListener(AVATAR_MODEL_CHANGED_EVENT, syncModel);
    return () => window.removeEventListener(AVATAR_MODEL_CHANGED_EVENT, syncModel);
  }, []);
  const previewSelection =
    libraryView === 'chat'
      ? retrieveAvatarGuidanceContext(
          [
            ...messages,
            ...(input.trim()
              ? [
                  buildUserTextMessage(input, {
                    id: 'preview-query',
                    createdAt: new Date().toISOString(),
                  }),
                ]
              : []),
          ],
          buildGuidanceSources({
            entries: pastEntries,
            principles,
            actions,
            future,
            graph: liveGraph,
            includeExpiredHistory:
              ['recall', 'review'].includes(launchContext.mode) &&
              resolveGuidanceBudget(
                input.trim() || resolveAvatarQueryScope(messages).scopedQuestion,
                { mode: launchContext.mode, expanded: expandedScope },
              ).scopeTier === 'expanded',
          }),
          launchContext,
          [],
          { expanded: expandedScope, smallWindow, excludedIds: excludedSources },
        )
      : null;
  const previewSources = previewSelection?.previewSources ?? [];
  const activeReferenceCount = previewSelection?.sources.length ?? 0;
  const historyHasExcludedSource = hasExcludedSourceInHistory(
    messages,
    excludedSources,
    previewSources,
  );
  const avatarMemoryReferences = buildAvatarMemoryReferences(
    liveGraph.objects.filter((m) => guidanceSources.some((s) => s.id === m.id)),
  ).map((ref) => ({ ...ref, aiPrivacyToken: model.privacyToken }));
  const reviewInbox = useAvatarReviewInbox({
    sessionId,
    storedMessages,
    userMessages,
    avatarMemoryReferences,
    prepareExtraction: (sourceMessages) =>
      model.saveSession({
        id: sessionId,
        mode: launchContext.mode,
        context: model.restoredSession?.context ?? launchContext,
        messages: sourceMessages,
        references,
        createdAt: model.sessionCreatedAt,
        updatedAt: Date.now(),
      }),
    onRefreshKnowledge: refreshAvatarKnowledge,
  });
  const graphPendingCount = liveGraph.objects.filter(
    (item) => item.status === 'candidate' && item.evidenceGate.isReadyForConfirmation,
  ).length;
  const pendingReviewCount = graphPendingCount + reviewInbox.pendingProposals.length;

  const handleDiscussMemory = (memory: import('../types').CognitiveObject) => {
    const prompt = memory.privacy.aiVisible
      ? t(
          `想聊聊这条记忆：「${selfMemoryVoice(memory.statement)}」`,
          `Let's talk about this memory: "${selfMemoryVoice(memory.statement)}"`,
        )
      : t(
          '想聊聊我记忆库里一条仅自己可见的个人想法',
          'I want to talk about a private note from my memory without sharing its text',
        );
    setInput((current) => (current.trim() ? `${current.trim()}\n${prompt}` : prompt));
    setLibraryView('chat');
  };

  return (
    <>
      <AvatarMemoryPanel model={model} chatActions={chatActions} />
      <AvatarChatSurface
        hasLocalModel={hasLocalModel}
        hostedModelStatus={props.hostedModelStatus}
        onOpenModel={props.onOpenModel}
        onRetryModelCheck={props.onRetryModelCheck}
        pendingReviewCount={pendingReviewCount}
        inboxProposals={reviewInbox.pendingProposals}
        onConfirmInboxProposal={reviewInbox.confirmProposal}
        onRejectInboxProposal={reviewInbox.rejectProposal}
        onDiscussMemory={handleDiscussMemory}
        organizeControls={
          general &&
          libraryView === 'chat' &&
          (reviewInbox.hasUnorganizedMessages ||
            reviewInbox.organizing ||
            Boolean(reviewInbox.statusNotice) ||
            Boolean(reviewInbox.errorNotice)) && (
            <div className="avatar-organize-bar">
              {(reviewInbox.hasUnorganizedMessages || reviewInbox.organizing) && (
                <button
                  type="button"
                  className="avatar-organize-trigger"
                  disabled={reviewInbox.organizing || chatPending}
                  onClick={() => void reviewInbox.organizeConversation()}
                >
                  {reviewInbox.organizing
                    ? t('正在整理本段记忆…', 'Organizing…')
                    : t('整理本段记忆', 'Organize this chat')}
                </button>
              )}
              {reviewInbox.statusNotice && (
                <span className="avatar-organize-status" role="status">
                  {reviewInbox.statusNotice}
                </span>
              )}
              {reviewInbox.errorNotice && (
                <div className="avatar-organize-error" role="alert">
                  <span>{reviewInbox.errorNotice}</span>
                  <button
                    type="button"
                    disabled={reviewInbox.organizing || chatPending}
                    onClick={() => void reviewInbox.organizeConversation()}
                  >
                    {t('重试整理', 'Retry')}
                  </button>
                </div>
              )}
            </div>
          )
        }
        sourceReview={
          libraryView === 'chat' && (previewSources.length > 0 || historyHasExcludedSource) && (
            <details className="avatar-message-references avatar-reference-capsule">
              <summary aria-label={t('本次携带资料快检', 'Review request sources')}>
                {t(`参考 · ${activeReferenceCount} 条`, `Sources · ${activeReferenceCount}`)}
              </summary>
              <p>
                {t(
                  '资料将发往当前配置的服务商，发出后中止无法撤回。取消勾选可从本次请求中剔除来源。',
                  'Data is sent to the configured provider. Aborting cannot retract data already sent. Uncheck a source to exclude it.',
                )}
              </p>
              <label>
                <input
                  type="checkbox"
                  checked={smallWindow}
                  onChange={(event) => setSmallWindow(event.target.checked)}
                />
                {t('小窗口模型：最多参考两条', 'Small context model: up to two sources')}
              </label>
              {previewSources.map((source) => (
                <label key={source.id} style={{ display: 'block' }}>
                  <input
                    type="checkbox"
                    checked={!excludedSources.includes(source.id)}
                    onChange={(event) =>
                      setExcludedSources((ids) =>
                        event.target.checked
                          ? ids.filter((id) => id !== source.id)
                          : [...ids, source.id],
                      )
                    }
                  />
                  {source.kind} · {source.text}
                </label>
              ))}
              {historyHasExcludedSource && (
                <div role="note" className="avatar-exclusion-history-notice">
                  <p>
                    {t(
                      '前文回复曾涉及你刚排除的资料；勾选下方选项可在本次请求中仅发送当前问题，不附带历史上下文。',
                      'Earlier replies referenced a source you excluded; check below to send only your current question without prior history.',
                    )}
                  </p>
                  <label>
                    <input
                      type="checkbox"
                      checked={sendLatestOnly}
                      onChange={(event) => setSendLatestOnly(event.target.checked)}
                    />
                    {t('仅发送本次问题', 'Send current question only')}
                  </label>
                </div>
              )}
              <button type="button" disabled={!input.trim() || chatPending} onClick={sendMessage}>
                {t('确认资料并发送', 'Confirm sources and send')}
              </button>
              <button
                type="button"
                disabled={
                  chatPending ||
                  !messages.some((message) => message.role === 'user')
                }
                onClick={() => {
                  setExpandedScope(true);
                  void requestReply(messages, true);
                }}
              >
                {t('扩大范围重新参考', 'Expand scope and retry')}
              </button>
            </details>
          )
        }
        pastEntries={pastEntries}
        graph={liveGraph}
        onReviseMemory={reviseMemory}
        candidateSummary={memoryCapture.companionSummary}
        chatError={chatError}
        chatListRef={chatListRef}
        hiddenMessageCount={chatViewport.hiddenMessageCount}
        chatPending={chatPending}
        companionSaving={memoryCapture.memorySaving}
        general={general}
        generating={memoryCapture.generatingMemory}
        input={input}
        inputRef={inputRef}
        launchContext={launchContext}
        focusedObjectText={getFocusText(guidanceSources, launchContext)}
        libraryView={libraryView}
        memoryFacets={
          memoryCapture.extractedFacets ??
          memoryCapture.inferMemoryFacets(
            memoryCapture.companionSummary ?? {
              text: '',
              mood_tags: [],
              event_tags: [],
            },
          )
        }
        memoryNature={memoryCapture.memoryNature}
        candidateKind={memoryCapture.candidateKind}
        candidateCategory={memoryCapture.candidateCategory}
        candidateSourceCount={memoryCapture.candidateSources.length}
        candidateSourceRefs={memoryCapture.candidateSources}
        candidatePosition={memoryCapture.candidatePosition}
        candidateTotal={memoryCapture.candidateTotal}
        replacementStatement={memoryCapture.replacementStatement}
        visibleMessages={chatViewport.visibleMessages}
        mobileShell={mobileShell}
        onAddMemory={() => {
          setLibraryView('chat');
          requestAnimationFrame(() => inputRef.current?.focus());
          memoryCapture.addMemory();
        }}
        onBack={onBack}
        onChangeInput={setInput}
        onConfirmMemory={memoryCapture.confirmMemory}
        onDismissMemory={memoryCapture.dismissMemory}
        onGenerateMemory={() => {
          void memoryCapture.generateCompanionSummary(storedMessages);
        }}
        onMemoryTextChange={(text) =>
          memoryCapture.companionSummary &&
          memoryCapture.setCompanionSummary({ ...memoryCapture.companionSummary, text })
        }
        onSetLibraryView={setLibraryView}
        onOpenSettings={onOpenSettings}
        onOpenFuture={() => onNavigateModule?.('future')}
        onShowEarlierMessages={chatViewport.showEarlier}
        onJumpToLatest={chatViewport.jumpToLatest}
        onRefreshKnowledge={refreshAvatarKnowledge}
        onRetry={() => {
          if (failedChat.current) void requestReply(failedChat.current);
        }}
        onStopGeneration={() => chatController.current?.abort()}
        streamDraft={streamDraft}
        onSelectEntry={onSelectEntry}
        onSend={sendMessage}
        onSubmitModeAction={() => {
          if (launchContext.mode === 'recall') continueRecall();
          else formUnderstanding();
        }}
        setChatError={setChatError}
        showToast={showToast}
        showJumpToLatest={chatViewport.showJumpToLatest}
        userMessageCount={userMessages.length}
        validRecallMemories={validRecallMemories}
        liveInsight={liveInsight}
        reliabilityTask={reliabilityTask}
        onOpenDraft={() => onNavigateModule?.('now')}
      />
    </>
  );
}
