import { resolveGuidanceBudget } from '../../../services/avatarGuidancePolicy';
import { aiPrivacyToken } from '../../../services/aiPrivacy';
import {
  retrieveAvatarGuidanceContext,
  resolveAvatarQueryScope,
} from '../state/avatarGuidanceContext';


import { modelError } from '../api/avatarModel';
import {
  isAccessibleDiaryEntry,
  parseAvatarQueryPlan,
} from '../../../services/avatarQueryPlan';
import {
  buildAvatarEvidenceMetricReply,
  findAvatarEvidenceMetric,
} from '../../../services/avatarEvidenceMetrics';
import { searchNeuralRelatedEntryIds } from '../../../services/neuralSemanticRecall';
import {
  buildGuidanceSources,
  detectAvatarConversationIntent,
} from '../../../services/avatarGuidance';
import { generateSecureId } from '../../../services/idGenerator';
import { chatWithAvatar } from '../api/avatar';




import type { ChatMessage } from '../../../types/avatarChat';


import {
  settleExpiredAvatarOntology,
} from '../../../services/avatarOntologyStore';


import type { useAvatarChatState } from './useAvatarChatState';
export function useAvatarReply(model: ReturnType<typeof useAvatarChatState>) {
  const { pastEntries, principles, actions, future, launchContext, language, setLiveGraph, privacyToken, buildAssistantTextMessage, setChatPending, setStreamDraft, streamDraftRef, expandedScope, smallWindow, excludedSources, setChatError, semanticRecallEnabled, setSemanticRecallStatus, chatController, semanticController, failedChat, setAssistantTurns, setMessages, references } = model;
  const requestReply = async (conversation: ChatMessage[], expand = expandedScope) => {
    if (chatController.current) return;
    const controller = new AbortController();
    chatController.current = controller;
    setChatPending(true);
    setChatError('');
    setStreamDraft('');
    streamDraftRef.current = '';
    failedChat.current = conversation;
    try {
      // A local statistics reply may already follow the question in the transcript.
      const lastUserIndex = conversation.findLastIndex((message) => message.role === 'user');
      const queryConversation = conversation.slice(0, lastUserIndex + 1);
      const { scopedQuestion: question } = resolveAvatarQueryScope(queryConversation);
      const plan = parseAvatarQueryPlan(question);
      const eligibleEntries = pastEntries.filter(
        (entry) =>
          isAccessibleDiaryEntry(entry) &&
          (!plan.range ||
            (entry.createdAt >= plan.range.start && entry.createdAt < plan.range.end)),
      );
      const intent = detectAvatarConversationIntent(question);
      const preferredEntryIds =
        semanticRecallEnabled &&
        (plan.kind === 'general_recall' || plan.kind === 'period_recall') &&
        ['unknown', 'advice', 'emotion'].includes(intent)
          ? await (async () => {
              const semanticRequestController = new AbortController();
              semanticController.current = semanticRequestController;
              let timedOut = false;
              const timeout = setTimeout(() => {
                timedOut = true;
                semanticRequestController.abort();
              }, 15_000);
              setSemanticRecallStatus('loading');
              try {
                const ids = await Promise.race([
                  searchNeuralRelatedEntryIds(
                    { title: '', content: question, tags: [] },
                    eligibleEntries,
                    3,
                    semanticRequestController.signal,
                  ),
                  new Promise<never>((_, reject) => {
                    semanticRequestController.signal.addEventListener(
                      'abort',
                      () => reject(new DOMException('Aborted', 'AbortError')),
                      { once: true },
                    );
                  }),
                ]);
                setSemanticRecallStatus('ready');
                return ids;
              } catch {
                setSemanticRecallStatus(semanticRequestController.signal.aborted && !timedOut ? 'idle' : 'failed');
                return [];
              } finally {
                clearTimeout(timeout);
                if (semanticController.current === semanticRequestController) semanticController.current = null;
              }
            })()
          : [];
      const freshGraph = await settleExpiredAvatarOntology();
      if (controller.signal.aborted) return;
      if (aiPrivacyToken(pastEntries, future, actions, principles, freshGraph) !== privacyToken) {
        setLiveGraph(freshGraph);
        throw new Error('privacy_changed');
      }
      const diagnostics = { privacyCount: 0, expiryCount: 0 };
      const { sources: context, manifest } = retrieveAvatarGuidanceContext(
        queryConversation,
        buildGuidanceSources({
          entries: pastEntries,
          principles,
          actions,
          future,
          graph: freshGraph,
          diagnostics,
          includeExpiredHistory:
            resolveGuidanceBudget(question, { mode: launchContext.mode, expanded: expand })
              .scopeTier === 'expanded' && ['recall', 'review'].includes(launchContext.mode),
        }),
        launchContext,
        preferredEntryIds,
        { expanded: expand, smallWindow, excludedIds: excludedSources, ...diagnostics },
      );
      const metric = findAvatarEvidenceMetric(question, pastEntries);
      const modelConversation = metric
        ? [
            ...conversation,
            {
              id: 'verified-count',
              aiPrivacyToken: privacyToken,
              role: 'user' as const,
              type: 'text' as const,
              created_at: new Date().toISOString(),
              content: `已核验统计：${buildAvatarEvidenceMetricReply(metric)} 请只回答用户的分析或建议部分。不得改写统计数量、将记录数解释为实际发生次数，或将推测当作事实。`,
            },
          ]
        : conversation;
      const reply = await chatWithAvatar(
        modelConversation,
        context,
        controller.signal,
        {
          mode: launchContext.mode,
          expanded: manifest.scopeTier === 'expanded',
          smallWindow,
          excludedIds: excludedSources,
        },
        (delta) => {
          streamDraftRef.current += delta;
          setStreamDraft(streamDraftRef.current);
        },
      );
      if (controller.signal.aborted) return;
      const replyReferences = context
        .flatMap((source) =>
          (source.evidence ?? []).map((evidence) => ({ evidence, reason: source.kind })),
        )
        .map(({ evidence, reason }) => {
          const entry = pastEntries.find(
            (candidate) => isAccessibleDiaryEntry(candidate) && candidate.id === evidence.entryId,
          );
          return entry
            ? {
                entryId: entry.id,
                title: entry.title,
                date: entry.createdAt,
                excerpt: evidence.text,
                reason,
              }
            : undefined;
        })
        .flatMap((reference) => (reference ? [reference] : []));
      const uniqueReplyReferences = Array.from(
        new Map(replyReferences.map((reference) => [reference.entryId, reference])).values(),
      );
      const sourceDates = uniqueReplyReferences
        .map((reference) => reference.date)
        .sort((a, b) => a - b);
      const assistantMessage = buildAssistantTextMessage(reply, {
        id: generateSecureId('msg'),
        createdAt: new Date().toISOString(),
        references: uniqueReplyReferences,
        modelAssistance: {
          sourceCount: context.length,
          manifest,
          ...(sourceDates.length
            ? {
                earliestSourceDate: sourceDates[0],
                latestSourceDate: sourceDates[sourceDates.length - 1],
              }
            : {}),
        },
      });
      setMessages((current) => [...current, assistantMessage]);
      setAssistantTurns((value) => value + 1);
      failedChat.current = null;
    } catch (error) {
      if (controller.signal.aborted) return;
      if (streamDraftRef.current.trim()) {
        setMessages((current) => [
          ...current,
          buildAssistantTextMessage(streamDraftRef.current, {
            id: generateSecureId('msg'),
            createdAt: new Date().toISOString(),
          }),
        ]);
        streamDraftRef.current = '';
      }
      setChatError(modelError(error instanceof Error ? error.message : '', language));
    } finally {
      setChatPending(false);
      setStreamDraft('');
      streamDraftRef.current = '';
      chatController.current = null;
    }
  };
  return requestReply;
}
