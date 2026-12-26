import { readAvatar } from '../../../services/avatarReadings';
import { answerReading, recheckReadingFocus } from '../../../services/avatarReadingDialogue';
import { detectAvatarRetrievalIntent } from '../state/avatarGuidanceContext';
import {
  answerAvatarEvidence,
  resolvePatternCorrection,
} from '../../../services/avatarEvidenceDialogue';
import { canAIReadEntry } from '../../../services/aiEntryAccess';
import { buildDeterministicEntryCountReply } from '../../../services/avatarQueryPlan';
import {
  buildAvatarEvidenceMetricReply,
  findAvatarEvidenceMetric,
} from '../../../services/avatarEvidenceMetrics';
import { generateSecureId } from '../../../services/idGenerator';
import {
  buildCompanionAcknowledgement,
  selectAvatarRecallMemories,
} from '../state/avatarInsightRules';

import type { ChatMessage } from '../../../types/avatarChat';
import type { CognitiveObject } from '../types';
import { readAvatarOntology } from '../../../services/avatarOntologyStore';

import { detectAvatarReliabilityTask, reliabilityReply } from '../state/avatarReliabilityTasks';
import { useAvatarMemoryCapture } from '../hooks/useAvatarMemoryCapture';
import { buildAvatarMemoryReferences } from '../state/avatarMemoryReferences';
import type { useAvatarChatState } from './useAvatarChatState';
import { useAvatarReply } from './useAvatarReply';
import { isLocalAvatarOnly } from '../api/avatarModel';
import { lookupAuthorizedEntries } from '../state/localEntryLookup';
export function useAvatarChatActions(
  model: ReturnType<typeof useAvatarChatState>,
  adviceAvailable: boolean,
) {
  const {
    pastEntries: allEntries,
    principles,
    showToast,
    launchContext,
    language,
    t,
    liveGraph,
    setLiveGraph,
    privacyToken,
    buildAssistantTextMessage,
    buildUserTextMessage,
    restoredSession,
    sessionId,
    sessionCreatedAt,
    input,
    setInput,
    setLibraryView,
    setReliabilityTask,
    chatController,
    general,
    guidanceSources: allSources,
    assistantTurns,
    setAssistantTurns,
    setRecallMemories,
    understanding,
    setUnderstanding,
    choosingCorrection,
    setChoosingCorrection,
    correctionIds,
    storedMessages,
    setMessages,
    messages,
    userMessages,
    references,
    saveSession,
  } = model;
  const excluded = new Set(model.excludedSources);
  const guidanceSources = excluded.size
    ? allSources.filter((s) => !excluded.has(s.id))
    : allSources;
  const pastEntries = excluded.size
    ? allEntries.filter((e) => !excluded.has(e.id) && !excluded.has('entry:' + e.id))
    : allEntries;
  const requestReply = useAvatarReply(model);
  const formUnderstanding = () => {
    void memoryCapture.generateCompanionSummary(storedMessages);
  };
  const continueRecall = () => {
    const query = input.trim();
    if (!query) {
      showToast(t('请输入想从过去查找的问题', 'Enter a question to search your past records.'));
      return;
    }
    setRecallMemories(selectAvatarRecallMemories(pastEntries, query));
    sendMessage();
  };
  const availableReadings = () =>
    excluded.size
      ? readAvatar(
          pastEntries,
          liveGraph,
          privacyToken,
          language === 'en',
          Date.now(),
          model.future,
          excluded,
        )
      : model.readingModel;
  // Preview only the same evidence the local dialogue can still use.
  const getReadingEvidence = () => {
    const available = availableReadings();
    const current = recheckReadingFocus(model.focusedReading, available.readings);
    return current && available.readings.includes(current) ? current : undefined;
  };
  const sendMessage = (question?: string) => {
    const content = (question ?? input).trim();
    if (!content || chatController.current) return;
    const userMessage = buildUserTextMessage(content, {
      id: generateSecureId('msg'),
      createdAt: new Date().toISOString(),
    });
    const activePatterns = liveGraph.objects.filter(
      (item) =>
        item.domain === 'my_understanding' &&
        item.status === 'confirmed' &&
        guidanceSources.some((s) => s.id === item.id),
    );
    const requestedReliabilityTask = general ? detectAvatarReliabilityTask(content) : null;
    const correcting =
      /(?:修正|修改|不认可|不认同|纠正|不符合).*(?:模式|理解)|(?:模式|理解).*(?:不对|错了|不符合)|(?:correct|edit|change|reject).*(?:pattern|understanding)/i.test(
        content,
      );
    let localAnswer: string | null = null;
    let localReferences: ChatMessage['references'];
    if (requestedReliabilityTask) {
      setReliabilityTask(requestedReliabilityTask);
      localAnswer =
        requestedReliabilityTask === 'backup' && isLocalAvatarOnly()
          ? t('前往「设置」中的「备份与恢复」。', 'Open Backup and restore in Settings.')
          : reliabilityReply(requestedReliabilityTask, language);
    } else if (correcting || choosingCorrection) {
      const { target, ordinal } = resolvePatternCorrection(
        content,
        activePatterns,
        choosingCorrection ? correctionIds.current : null,
      );
      if (target) {
        setUnderstanding(target);
        setChoosingCorrection(false);
        localAnswer = isLocalAvatarOnly()
          ? t('可在详情中选择「暂不采用」。', 'You can reject this understanding in its details.')
          : t(
              '请在弹窗中修正这条理解，或选择不认可。你的决定保存后会生效。',
              'Edit this understanding in the dialog or reject it. Your choice takes effect when saved.',
            );
      } else if (!activePatterns.length) {
        setChoosingCorrection(false);
        localAnswer = t('目前还没有你认可的模式。', 'No confirmed patterns yet.');
      } else if (correcting || ordinal) {
        setChoosingCorrection(true);
        correctionIds.current = activePatterns.map((item) => item.id);
        localAnswer =
          t(
            '你想修正哪一条？请回复完整描述或下面的编号：\n',
            'Which pattern would you like to edit? Reply with the full statement or its number:\n',
          ) + activePatterns.map((item, i) => `${i + 1}. ${item.statement}`).join('\n');
      } else setChoosingCorrection(false);
    }
    if (/^(?:我最近记录了什么|What did I last record)[？?]?$/i.test(content)) {
      const latest = pastEntries
        .filter((entry) => canAIReadEntry(entry) && entry.createdAt <= Date.now())
        .sort((a, b) => b.createdAt - a.createdAt)[0];
      if (latest) {
        const date = new Date(latest.createdAt).toLocaleDateString(
          language === 'zh' ? 'zh-CN' : 'en-US',
        );
        const line = latest.content.replace(/\s+/g, ' ').trim();
        const snippet = line.slice(0, 96) + (line.length > 96 ? '…' : '');
        const title =
          latest.title && !['Trace Record', 'Legacy Record', '原记录'].includes(latest.title)
            ? latest.title
            : t('原记录', 'Original entry');
        localAnswer = date + ' · ' + (snippet || title);
        localReferences = [
          {
            entryId: latest.id,
            title,
            date: latest.createdAt,
            excerpt: snippet,
            reason: t('最近的已授权记录', 'Latest authorized record'),
          },
        ];
      } else
        localAnswer = t('没有可供查找的已授权记录。', 'There are no authorized entries to search.');
    }
    const available = availableReadings();
    const focus = model.focusedReading;
    const grounded =
      general && !localAnswer
        ? answerReading(content, available, recheckReadingFocus(focus, available.readings))
        : undefined;
    if (grounded) {
      localAnswer = grounded.text;
      localReferences = grounded.references;
    }
    const metric =
      !grounded && language === 'zh' ? findAvatarEvidenceMetric(content, pastEntries) : null;
    if (metric) {
      localAnswer = buildAvatarEvidenceMetricReply(metric);
      if (metric.asksAdvice && !adviceAvailable)
        localAnswer += '\n本机只核对了记录，无法据此给出可靠建议。';
      const byId = new Map(pastEntries.map((e) => [e.id, e]));
      localReferences = [...metric.matches, ...metric.candidates].flatMap((match) => {
        const entry = byId.get(match.entryId);
        if (!entry) return [];
        const source = match.supplementId
          ? entry.supplements?.find((s) => s.id === match.supplementId && !s.isEncrypted)
          : entry;
        if (!source) return [];
        return [
          {
            entryId: entry.id,
            title:
              entry.title && !['Trace Record', 'Legacy Record', '原记录'].includes(entry.title)
                ? entry.title
                : t('原记录', 'Original entry'),
            date: source.createdAt,
            excerpt: source.content.replace(/\s+/g, ' ').trim().slice(0, 120),
            reason:
              match.reason === 'candidate'
                ? '相近表达 · ' + match.matchedTerms.join('、') + '（未计入）'
                : match.reason === 'tag'
                  ? t('明确标签', 'Explicit tag')
                  : match.supplementId
                    ? t('补充中明确表达', 'Explicit statement in a supplement')
                    : t('原文明确表达', 'Explicit statement in the record'),
          },
        ];
      });
    }
    if (detectAvatarRetrievalIntent(content) !== 'decision_support') {
      localAnswer ??= answerAvatarEvidence(content, liveGraph, principles, pastEntries, language, {
        sources: guidanceSources,
        excluded,
        privacyToken,
      });
    }
    if (language === 'zh') localAnswer ??= buildDeterministicEntryCountReply(content, pastEntries);
    if (!localAnswer && isLocalAvatarOnly()) {
      const result = lookupAuthorizedEntries(content, pastEntries, language);
      localAnswer = result.text;
      localReferences = result.references;
    }
    if (localAnswer) {
      const answeredMessages = [
        ...messages,
        userMessage,
        buildAssistantTextMessage(localAnswer, {
          id: generateSecureId('msg'),
          createdAt: new Date().toISOString(),
          modelAssistance: {
            sourceCount: 0,
            manifest: {
              mode: launchContext.mode,
              scopeTier: 'local_deterministic',
              appliedLimit: 0,
              matchedCount: 0,
              filteredOutByPrivacyCount: 0,
              filteredOutByExpiryCount: 0,
              excludedByUserCount: 0,
              searchedTags: [],
              breakdown: { aboutMeCount: 0, understandingCount: 0, rawRecordCount: 0 },
              triggeredGuardrailIds: [],
              canExpandScope: false,
            },
          },
          ...(localReferences?.length ? { references: localReferences } : {}),
        }),
      ];
      setMessages((current) => [...current, ...answeredMessages.slice(-2)]);
      setInput('');
      if (metric?.asksAdvice && adviceAvailable && general) {
        void requestReply(answeredMessages);
      }
      return;
    }
    const nextRecallMemories = selectAvatarRecallMemories(pastEntries, content);
    const nextUserMessages = [...userMessages, userMessage];
    const nextMessages = [...messages, userMessage];
    const acknowledgement =
      general || language === 'en'
        ? null
        : buildCompanionAcknowledgement(nextUserMessages, assistantTurns, nextRecallMemories);
    setRecallMemories(nextRecallMemories);
    setMessages((current) => {
      const next = [...current, userMessage];
      if (!acknowledgement) return next;
      return [
        ...next,
        buildAssistantTextMessage(acknowledgement, {
          id: generateSecureId('msg'),
          createdAt: new Date().toISOString(),
        }),
      ];
    });
    if (acknowledgement) setAssistantTurns((value) => value + 1);
    setInput('');
    if (general) void requestReply(nextMessages);
  };
  const memoryCapture = useAvatarMemoryCapture({
    sessionId,
    avatarMemoryReferences: buildAvatarMemoryReferences(
      liveGraph.objects.filter((m) => guidanceSources.some((s) => s.id === m.id)),
    ).map((ref) => ({ ...ref, aiPrivacyToken: privacyToken })),
    showToast,
    refreshAvatarMemories: () => {
      void readAvatarOntology().then(setLiveGraph);
    },
    appendReviewMessage: (statement) => {
      const next = [
        ...storedMessages,
        buildUserTextMessage(statement, {
          id: generateSecureId('msg'),
          createdAt: new Date().toISOString(),
        }),
      ];
      setMessages(next);
      return next;
    },
    prepareExtraction: (sourceMessages) =>
      saveSession({
        id: sessionId,
        mode: launchContext.mode,
        context: restoredSession?.context ?? launchContext,
        messages: sourceMessages,
        references,
        createdAt: sessionCreatedAt,
        updatedAt: Date.now(),
      }),
  });

  const reviseMemory = async (object: CognitiveObject, statement: string) => {
    const message = buildUserTextMessage(statement, {
      id: generateSecureId('msg'),
      createdAt: new Date().toISOString(),
    });
    const next = [...storedMessages, message];
    // Revalidation appends to this same evidence history. Preserve the first
    // correction's identity even if the user edits the proposal a second time.
    setMessages(next);
    const offered = await memoryCapture.generateCompanionSummary(next, false, object);
    if (!offered) throw new Error('revision_unavailable');
  };

  return {
    formUnderstanding,
    continueRecall,
    sendMessage,
    getReadingEvidence,
    memoryCapture,
    reviseMemory,
    requestReply,
  };
}
