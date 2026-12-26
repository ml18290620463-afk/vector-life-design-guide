import { visibleArchiveIds } from '../../../services/avatarOntologyArchive';
import { AvatarInboxProposals } from './AvatarInboxProposals';
import { reviewDeadline, reviewExpired } from '../../../services/avatarReviewExpiry';
import { settleExpiredAvatarOntology } from '../../../services/avatarOntologyStore';
import {
  hasExcludedSourceInHistory,
  resolveGuidanceBudget,
} from '../../../services/avatarGuidancePolicy';
import {
  retrieveAvatarGuidanceContext,
  getFocusText,
  resolveAvatarQueryScope,
} from '../state/avatarGuidanceContext';

import { AVATAR_MODEL_CHANGED_EVENT, isLocalAvatarOnly, readAvatarModel } from '../api/avatarModel';

import React, { useEffect, useState } from 'react';
import { buildGuidanceSources } from '../../../services/avatarGuidance';

import { type AvatarOntologySnapshot } from '../../../services/avatarOntologyStore';

import { AvatarChatSurface } from './AvatarChatSurface';
import type { AvatarChatPageProps } from './avatarChatPageTypes';
import { useAvatarChatState } from './useAvatarChatState';
import { useAvatarChatActions } from './useAvatarChatActions';
import { useAvatarReviewInbox } from './useAvatarReviewInbox';
import { AvatarMemoryPanel } from './AvatarMemoryPanel';
import { buildAvatarMemoryReferences } from '../state/avatarMemoryReferences';
import { commitAvatarOntology } from '../../../services/avatarOntologyStore';
export function AvatarChatRuntime(
  props: AvatarChatPageProps & { initialGraph: AvatarOntologySnapshot },
) {
  const model = useAvatarChatState(props);
  const chatActions = useAvatarChatActions(
    model,
    !isLocalAvatarOnly() &&
      (Boolean(readAvatarModel()) ||
        props.hostedModelStatus === 'available' ||
        props.hostedModelStatus === undefined),
  );
  const {
    pastEntries,
    principles,
    actions,
    future,
    onNavigateModule,
    mobileShell,
    onBack,
    onOpenSettings,
    showToast,
    launchContext,
    onSelectEntry,
    t,
    liveGraph,
    buildUserTextMessage,
    sessionId,
    input,
    setInput,
    chatPending,
    streamDraft,
    expandedScope,
    setExpandedScope,
    smallWindow,
    setSmallWindow,
    excludedSources,
    setExcludedSources,
    sendLatestOnly,
    setSendLatestOnly,
    libraryView,
    setLibraryView,
    chatError,
    reliabilityTask,
    chatController,
    general,
    refreshAvatarKnowledge,
    guidanceSources,
    inputRef,
    chatListRef,
    understanding,
    setUnderstanding,
    storedMessages,
    messages,
    userMessages,
    chatViewport,
    validRecallMemories,
    liveInsight,
    references,
  } = model;
  const {
    formUnderstanding,
    continueRecall,
    sendMessage,
    memoryCapture,
    reviseMemory,
    requestReply,
  } = chatActions;
  const [hasLocalModel, setHasLocalModel] = useState(() => Boolean(readAvatarModel()));
  useEffect(() => {
    const syncModel = () => setHasLocalModel(Boolean(readAvatarModel()));
    window.addEventListener(AVATAR_MODEL_CHANGED_EVENT, syncModel);
    return () => window.removeEventListener(AVATAR_MODEL_CHANGED_EVENT, syncModel);
  }, []);
  const previewSelection =
    !isLocalAvatarOnly() && libraryView === 'chat'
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
  const [reviewBusy, setReviewBusy] = useState(false);
  const candidates = liveGraph.objects.filter((item) => item.status === 'candidate');
  const deadline = [...candidates, ...reviewInbox.pendingProposals].reduce(
    (min, item) => Math.min(min, reviewDeadline(item)),
    Infinity,
  );
  const reloadInbox = reviewInbox.reloadInbox;
  useEffect(() => {
    if (!Number.isFinite(deadline)) return;
    let timer: number;
    let active = true;
    const check = () => {
      window.clearTimeout(timer);
      const remaining = deadline - Date.now();
      if (remaining > 0) {
        timer = window.setTimeout(check, Math.min(remaining, 2147483647));
        return;
      }
      reloadInbox();
      void settleExpiredAvatarOntology()
        .then(() => {
          if (active) refreshAvatarKnowledge();
        })
        .catch(() => {});
      timer = window.setTimeout(check, 300000);
    };
    check();
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [deadline, refreshAvatarKnowledge, reloadInbox]);
  const visibleIds = visibleArchiveIds(liveGraph, pastEntries);
  const permitted = (p: (typeof reviewInbox.pendingProposals)[number]) =>
    !reviewExpired(p) && (!p.targetObjectId || visibleIds.has(p.targetObjectId));
  const activeProposals = reviewInbox.activeProposals.filter(permitted);
  const pendingProposals = reviewInbox.pendingProposals.filter(permitted);
  const graphPendingCount = candidates.filter(
    (item) =>
      visibleIds.has(item.id) &&
      !reviewExpired(item) &&
      (item.domain !== 'my_understanding' || item.evidenceGate.isReadyForConfirmation),
  ).length;
  const pendingReviewCount = graphPendingCount + pendingProposals.length;

  // Reading and immediately disagreeing may arrive before the read mark
  // commits. Serialize our own writes, retaining the store's revision check.
  const feedbackWrite = React.useRef(Promise.resolve(-1));
  const feedback = (id: string, action: 'read' | 'dismiss' | 'undo') => {
    const key = action === 'read' ? 'readInsights' : 'dismissedInsights';
    if (action !== 'undo' && liveGraph[key]?.includes(id)) return;
    feedbackWrite.current = feedbackWrite.current.then(async (previous) => {
      try {
        const next = await commitAvatarOntology(Math.max(previous, liveGraph.revision), (graph) => {
          const rest = (graph[key] ?? []).filter((item) => item !== id);
          graph[key] = action === 'undo' ? rest : [id, ...rest].slice(0, 128);
        });
        model.setLiveGraph((current) => (current.revision > next.revision ? current : next));
        if (action === 'dismiss') {
          model.setFocus(null);
          setLibraryView('insights');
        }
        return next.revision;
      } catch {
        if (action !== 'read') showToast(t('资料已更新，请重试。', 'Records changed. Try again.'));
        return -1;
      }
    });
  };

  if (model.verifying)
    return (
      <div role="status">
        {model.verificationDelayed ? (
          <button type="button" onClick={model.retryVerification}>
            {t('重新核验', 'Retry verification')}
          </button>
        ) : (
          t('正在核验分身资料…', 'Verifying sources…')
        )}
      </div>
    );
  return (
    <>
      {libraryView === 'chat' && activeProposals.length > 0 && (
        <AvatarInboxProposals
          key={activeProposals[0].id}
          graph={liveGraph}
          proposals={activeProposals}
          saving={reviewBusy}
          setSaving={setReviewBusy}
          onClose={reviewInbox.closeReview}
          t={t}
          showToast={showToast}
          onConfirmProposal={reviewInbox.confirmProposal}
          onRejectProposal={reviewInbox.rejectProposal}
        />
      )}
      <AvatarMemoryPanel model={model} chatActions={chatActions} />
      <AvatarChatSurface
        hasLocalModel={hasLocalModel}
        hostedModelStatus={props.hostedModelStatus}
        onOpenModel={props.onOpenModel}
        onRetryModelCheck={props.onRetryModelCheck}
        pendingReviewCount={pendingReviewCount}
        inboxProposals={pendingProposals}
        onConfirmInboxProposal={reviewInbox.confirmProposal}
        onRejectInboxProposal={reviewInbox.rejectProposal}
        readings={model.readingModel.readings}
        focusedReading={model.focusedReading}
        getReadingEvidence={chatActions.getReadingEvidence}
        onCloseReading={() => model.setFocus(null)}
        onDismissInsight={(r) => r.feedbackKey && feedback(r.feedbackKey, 'dismiss')}
        onUndoInsight={
          model.readingModel.undoKey
            ? () => feedback(model.readingModel.undoKey!, 'undo')
            : undefined
        }
        onAskReading={(r) => {
          model.askReading(r);
          if (r.feedbackKey) feedback(r.feedbackKey, 'read');
        }}
        onDiscussMemory={(memory) => {
          const r = model.readingModel.readings.find(
            (item) => item.page === 'library' && item.id === memory.id,
          );
          if (r) model.askReading(r);
        }}
        organizeControls={
          !isLocalAvatarOnly() &&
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
          !isLocalAvatarOnly() &&
          libraryView === 'chat' &&
          (previewSources.length > 0 || historyHasExcludedSource) && (
            <details className="avatar-message-references avatar-reference-capsule">
              <summary aria-label={t('本次携带资料快检', 'Review request sources')}>
                {t(`参考 · ${activeReferenceCount} 条`, `Sources · ${activeReferenceCount}`)}
              </summary>
              <p>
                {t(
                  '所选资料将发送给模型服务商，发出后无法撤回。',
                  'Selected sources go to your model provider. Sent data cannot be recalled.',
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
                      '之前的回复仍含已排除的资料。',
                      'Earlier replies still reference excluded sources.',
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
              <button
                type="button"
                disabled={!input.trim() || chatPending}
                onClick={() => sendMessage()}
              >
                {t('确认资料并发送', 'Confirm sources and send')}
              </button>
              <button
                type="button"
                disabled={chatPending || !messages.some((message) => message.role === 'user')}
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
        chatError={chatError?.message}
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
        onSetLibraryView={(view) => {
          if (view === libraryView) return;
          model.setFocus(null);
          setLibraryView(view);
        }}
        onOpenSettings={onOpenSettings}
        onOpenFuture={() => onNavigateModule?.('future')}
        onShowEarlierMessages={chatViewport.showEarlier}
        onJumpToLatest={chatViewport.jumpToLatest}
        onRefreshKnowledge={refreshAvatarKnowledge}
        onRetry={
          chatError?.kind === 'reply' ? () => void requestReply(chatError.conversation) : undefined
        }
        onStopGeneration={() => chatController.current?.abort()}
        streamDraft={streamDraft}
        onSelectEntry={onSelectEntry}
        onSend={sendMessage}
        onSubmitModeAction={() => {
          if (launchContext.mode === 'recall') continueRecall();
          else formUnderstanding();
        }}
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
