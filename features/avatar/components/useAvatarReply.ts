import { resolveGuidanceBudget } from '../../../services/avatarGuidancePolicy';
import { aiPrivacyToken } from '../../../services/aiPrivacy';
import {
  retrieveAvatarGuidanceContext,
  resolveAvatarQueryScope,
} from '../state/avatarGuidanceContext';

import { modelError } from '../api/avatarModel';
import { isAccessibleDiaryEntry, parseAvatarQueryPlan } from '../../../services/avatarQueryPlan';
import {
  buildAvatarEvidenceMetricReply,
  findAvatarEvidenceMetric,
} from '../../../services/avatarEvidenceMetrics';
import { findExpandedRecallEntryIds } from '../../../services/avatarQueryExpansion';
import {
  buildGuidanceSources,
  detectAvatarConversationIntent,
  isAvatarContextContinuation,
} from '../../../services/avatarGuidance';
import { generateSecureId } from '../../../services/idGenerator';
import { chatWithAvatar, expandAvatarRecallTerms } from '../api/avatar';

import type { ChatMessage } from '../../../types/avatarChat';

import { settleExpiredAvatarOntology } from '../../../services/avatarOntologyStore';

import type { useAvatarChatState } from './useAvatarChatState';
export function useAvatarReply(model: ReturnType<typeof useAvatarChatState>) {
  const {
    pastEntries,
    principles,
    actions,
    future,
    launchContext,
    language,
    setLiveGraph,
    privacyToken,
    buildAssistantTextMessage,
    setChatPending,
    setStreamDraft,
    streamDraftRef,
    expandedScope,
    smallWindow,
    excludedSources,
    sendLatestOnly,
    setFailure,
    chatController,
    setAssistantTurns,
    setMessages,
    references,
  } = model;
  const requestReply = async (conversation: ChatMessage[], expand = expandedScope) => {
    if (chatController.current) return;
    const controller = new AbortController();
    chatController.current = controller;
    setChatPending(true);
    setFailure(null);
    setStreamDraft('');
    streamDraftRef.current = '';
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
      const freshGraph = await settleExpiredAvatarOntology();
      if (controller.signal.aborted) return;
      if (aiPrivacyToken(pastEntries, future, actions, principles, freshGraph) !== privacyToken) {
        setLiveGraph(freshGraph);
        throw new Error('privacy_changed');
      }
      const excludedSet = new Set(excludedSources);
      const searchableEntries = eligibleEntries.filter(
        (entry) => !excludedSet.has(entry.id) && !excludedSet.has(`entry:${entry.id}`),
      );
      const metric = findAvatarEvidenceMetric(question, pastEntries);
      const localExpandedIds = findExpandedRecallEntryIds(question, searchableEntries, [], 3);
      const basePreferredIds = Array.from(
        new Set([
          ...(metric ? metric.matches.map((match) => match.entryId) : []),
          ...localExpandedIds,
        ]),
      );
      const buildContext = (preferredIds: string[]) => {
        const diagnostics = { privacyCount: 0, expiryCount: 0 };
        return retrieveAvatarGuidanceContext(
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
          preferredIds,
          { expanded: expand, smallWindow, excludedIds: excludedSources, ...diagnostics },
        );
      };
      let retrieval = buildContext(basePreferredIds);
      const needsSemanticExpansion =
        searchableEntries.length > 0 &&
        retrieval.manifest.matchedCount === 0 &&
        !isAvatarContextContinuation(question) &&
        !/(?:刚才|刚刚|前面|上面|之前)(?:聊了|说了|问了)(?:什么|啥)/.test(question) &&
        (plan.kind === 'general_recall' || plan.kind === 'period_recall') &&
        ['unknown', 'advice', 'emotion'].includes(intent);
      if (needsSemanticExpansion) {
        const expandedTerms = await expandAvatarRecallTerms(question, controller.signal);
        if (controller.signal.aborted) return;
        if (expandedTerms.length > 0) {
          const llmMatchedIds = findExpandedRecallEntryIds(
            question,
            searchableEntries,
            expandedTerms,
            3,
          );
          if (llmMatchedIds.length > 0) {
            retrieval = buildContext(Array.from(new Set([...basePreferredIds, ...llmMatchedIds])));
          }
        }
      }
      const { sources: context, manifest } = retrieval;
      const baseConversation = sendLatestOnly
        ? lastUserIndex >= 0
          ? [conversation[lastUserIndex]]
          : conversation
        : conversation;
      const modelConversation =
        metric && !sendLatestOnly
          ? [
              ...baseConversation,
              {
                id: 'verified-count',
                aiPrivacyToken: privacyToken,
                role: 'user' as const,
                type: 'text' as const,
                created_at: new Date().toISOString(),
                content: `已核验统计：${buildAvatarEvidenceMetricReply(metric)} 请只回答用户的分析或建议部分。不得改写统计数量、将记录数解释为实际发生次数，或将推测当作事实。`,
              },
            ]
          : baseConversation;
      const reply = await chatWithAvatar(
        modelConversation,
        context,
        controller.signal,
        {
          mode: launchContext.mode,
          expanded: manifest.scopeTier === 'expanded',
          smallWindow,
          onlyLatestQuestion: sendLatestOnly,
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
      const usedSourceIds = [
        ...new Set([
          ...context.map((source) => source.id),
          ...context.flatMap((source) =>
            (source.evidence ?? [])
              .map((item) => item.entryId)
              .filter((id): id is string => Boolean(id))
              .flatMap((id) => [id, `entry:${id}`]),
          ),
        ]),
      ];
      const assistantMessage = buildAssistantTextMessage(reply, {
        id: generateSecureId('msg'),
        createdAt: new Date().toISOString(),
        references: uniqueReplyReferences,
        modelAssistance: {
          sourceCount: context.length,
          usedSourceIds,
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
      setFailure({
        kind: 'reply',
        message: modelError(error instanceof Error ? error.message : '', language),
        privacyToken,
        conversation,
      });
    } finally {
      setChatPending(false);
      setStreamDraft('');
      streamDraftRef.current = '';
      chatController.current = null;
    }
  };
  return requestReply;
}
