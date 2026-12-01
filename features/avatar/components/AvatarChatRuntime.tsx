import { resolveGuidanceBudget } from '../../../services/avatarGuidancePolicy';
import {
  retrieveAvatarGuidanceContext,
  getFocusText,
  resolveAvatarQueryScope,
} from '../state/avatarGuidanceContext';


import { readAvatarModel } from '../api/avatarModel';




import React from 'react';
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
import { AvatarMemoryPanel } from './AvatarMemoryPanel';
export function AvatarChatRuntime(props: AvatarChatPageProps & { initialGraph: AvatarOntologySnapshot }) {
  const model = useAvatarChatState(props);
  const chatActions = useAvatarChatActions(model);
  const { draft, setDraft, pastEntries, principles, actions, future, onNavigateModule, sending, mobileShell, onBack, onRouteChange, onSend, showToast, launchContext, onSelectEntry, t, liveGraph, buildUserTextMessage, sessionId, input, setInput, chatPending, streamDraft, expandedScope, setExpandedScope, smallWindow, setSmallWindow, excludedSources, setExcludedSources, libraryView, setLibraryView, chatError, setChatError, semanticRecallEnabled, setSemanticRecallEnabled, semanticRecallStatus, setSemanticRecallStatus, reliabilityTask, chatController, semanticController, failedChat, general, refreshAvatarKnowledge, guidanceSources, inputRef, chatListRef, preview, setPreview, understanding, setUnderstanding, generating, storedMessages, messages, userMessages, chatViewport, validRecallMemories, liveInsight, references } = model;
  const { formUnderstanding, continueRecall, finish, sendMessage, memoryCapture, reviseMemory, requestReply } = chatActions;

  return (
    <>
      <AvatarMemoryPanel model={model} chatActions={chatActions} />
      <AvatarChatSurface
        hasLocalModel={Boolean(readAvatarModel())}
        sourceReview={
          libraryView === 'chat' && (
            <details className="avatar-message-references">
              <summary>{t('本次携带资料快检', 'Review request sources')}</summary>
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
              {retrieveAvatarGuidanceContext(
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
                { expanded: expandedScope, smallWindow },
              ).sources.map((source) => (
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
              <button type="button" disabled={!input.trim() || chatPending} onClick={sendMessage}>
                {t('确认资料并发送', 'Confirm sources and send')}
              </button>
              <button
                type="button"
                disabled={
                  launchContext.mode === 'capture' ||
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
        semanticRecallEnabled={semanticRecallEnabled}
        semanticRecallStatus={semanticRecallStatus}
        onToggleSemanticRecall={(enabled) => {
          if (!enabled) semanticController.current?.abort();
          setSemanticRecallEnabled(enabled);
          localStorage.setItem('vector-semantic-recall-enabled', String(enabled));
          setSemanticRecallStatus('idle');
        }}
        chatListRef={chatListRef}
        hiddenMessageCount={chatViewport.hiddenMessageCount}
        chatPending={chatPending}
        companionSaving={memoryCapture.memorySaving}
        general={general}
        generating={generating || memoryCapture.generatingMemory}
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
              record_time: '',
              display_time: '',
              is_sparse: false,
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
        draft={draft}
        replacementStatement={memoryCapture.replacementStatement}
        visibleMessages={chatViewport.visibleMessages}
        mobileShell={mobileShell}
        onAddMemory={() => {
          setLibraryView('chat');
          inputRef.current?.focus();
          memoryCapture.addMemory();
        }}
        onBack={onBack}
        onChangeInput={setInput}
        onConfirmMemory={memoryCapture.confirmMemory}
        onDismissMemory={memoryCapture.dismissMemory}
        onEditTags={() => {
          if (preview)
            setDraft((current) => ({
              ...current,
              mood_tags: preview.mood_tags,
              event_tags: preview.event_tags,
            }));
          onRouteChange('tags');
        }}
        onGenerateMemory={() => {
          void memoryCapture.generateCompanionSummary(storedMessages);
        }}
        onMemoryTextChange={(text) =>
          memoryCapture.companionSummary &&
          memoryCapture.setCompanionSummary({ ...memoryCapture.companionSummary, text })
        }
        onSetLibraryView={setLibraryView}
        onOpenSettings={() => onRouteChange('avatar-settings')}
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
        onSendPreview={(payload) => void onSend(payload, sessionId)}
        onSetPreview={setPreview}
        onSubmitModeAction={() => {
          if (launchContext.mode === 'capture') void finish();
          else if (launchContext.mode === 'recall') continueRecall();
          else formUnderstanding();
        }}
        preview={preview}
        sending={sending}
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
