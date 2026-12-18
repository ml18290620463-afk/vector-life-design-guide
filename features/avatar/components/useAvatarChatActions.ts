import { detectAvatarRetrievalIntent } from '../state/avatarGuidanceContext';
import {
  answerAvatarEvidence,
  resolvePatternCorrection,
} from '../../../services/avatarEvidenceDialogue';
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
export function useAvatarChatActions(model: ReturnType<typeof useAvatarChatState>) {
  const {
    pastEntries,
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
    guidanceSources,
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
  const sendMessage = () => {
    const content = input.trim();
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
      localAnswer = reliabilityReply(requestedReliabilityTask, language);
    } else if (correcting || choosingCorrection) {
      const { target, ordinal } = resolvePatternCorrection(
        content,
        activePatterns,
        choosingCorrection ? correctionIds.current : null,
      );
      if (target) {
        setUnderstanding(target);
        setChoosingCorrection(false);
        localAnswer = t(
          '请在弹窗中修正这条理解，或选择不认可。你的决定保存后会生效。',
          'Edit this understanding in the dialog or reject it. Your choice takes effect when saved.',
        );
      } else if (!activePatterns.length) {
        setChoosingCorrection(false);
        localAnswer = t(
          '目前还没有你认可的模式。继续告诉我具体经历、反应和结果；我会在分身档案中形成候选理解，并请你通过弹窗确认或修正。',
          'No confirmed patterns yet. Share specific experiences, reactions, and outcomes. Candidate understandings require your review.',
        );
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
    const metric = language === 'zh' ? findAvatarEvidenceMetric(content, pastEntries) : null;
    if (metric) {
      localAnswer = buildAvatarEvidenceMetricReply(metric);
      localReferences = metric.matches.flatMap((match) => {
        const entry = pastEntries.find((candidate) => candidate.id === match.entryId);
        if (!entry) return [];
        return [
          {
            entryId: entry.id,
            title: entry.title || t('未命名记录', 'Untitled record'),
            date: entry.createdAt,
            excerpt: entry.content.replace(/\s+/g, ' ').trim().slice(0, 120),
            reason:
              match.reason === 'tag'
                ? t('明确标签', 'Explicit tag')
                : t('原文明确表达', 'Explicit statement in the record'),
          },
        ];
      });
    }
    if (detectAvatarRetrievalIntent(content) !== 'decision_support') {
      localAnswer ??= answerAvatarEvidence(
        content,
        liveGraph,
        principles.filter((p) => guidanceSources.some((s) => s.kind === '原则' && s.id === p.id)),
        pastEntries,
        language,
      );
    }
    if (language === 'zh') localAnswer ??= buildDeterministicEntryCountReply(content, pastEntries);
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
      if (
        metric &&
        general &&
        /(为什么|为何|怎么|建议|分析|总结|why|how|advice|analy[sz]e|summari[sz]e)/i.test(content)
      ) {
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
    await memoryCapture.generateCompanionSummary(next, false, object);
  };

  return {
    formUnderstanding,
    continueRecall,
    sendMessage,
    memoryCapture,
    reviseMemory,
    requestReply,
  };
}
