import { readAvatar, type Reading } from '../../../services/avatarReadings';
import { DEFAULT_AVATAR_CONTEXT } from '../types';
import { useAvatarLanguage } from '../../../hooks/useSharedLanguage';
import { aiPrivacyToken, isAIMessageAllowed } from '../../../services/aiPrivacy';

import { isAccessibleDiaryEntry } from '../../../services/avatarQueryPlan';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildGuidanceSources } from '../../../services/avatarGuidance';
import { generateSecureId } from '../../../services/idGenerator';
import {
  buildAvatarStructuredInsight,
  selectAvatarRecallMemories,
} from '../state/avatarInsightRules';
import type { AvatarRecallMemory } from '../state/avatarInsightRules';
import {
  entryToRecallMemory,
  buildAssistantTextMessage as rawbuildAssistantTextMessage,
  buildUserTextMessage as rawbuildUserTextMessage,
  getAvatarIntroMessages,
  readAndMarkAvatarIntroFirstVisit,
} from '../state/avatarChatRules';
import type { ChatMessage } from '../../../types/avatarChat';
import type { AvatarSourceReference, CognitiveObject } from '../types';
import {
  readAvatarOntology,
  StaleAvatarReplyError,
  readAvatarConfirmationPreview,
  type AvatarOntologySnapshot,
} from '../../../services/avatarOntologyStore';
import {
  createAvatarSessionWriter,
  selectAvatarConversation,
} from '../../../services/avatarOntologySessions';
import { subscribeVault, refreshLocalVault } from '../../../services/vaultTransaction';
import { useAvatarChatViewport } from '../hooks/useAvatarChatViewport';
import type { AvatarChatPageProps } from './avatarChatPageTypes';

type ChatFailure =
  | { kind: 'local'; message: string }
  | { kind: 'reply'; message: string; privacyToken: string; conversation: ChatMessage[] };

export function useAvatarChatState({
  initialGraph,
  pastEntries,
  principles = [],
  actions = [],
  future,
  onNavigateModule,
  mobileShell = false,
  onBack,
  onOpenSettings,
  showToast,
  launchContext = DEFAULT_AVATAR_CONTEXT,
  onSelectEntry,
}: AvatarChatPageProps & { initialGraph: AvatarOntologySnapshot }) {
  const { language, t } = useAvatarLanguage();
  const [liveGraph, setLiveGraph] = useState(initialGraph);
  const [verification, setVerification] = useState<string | null>(null);
  const privacyToken = aiPrivacyToken(pastEntries, future, actions, principles, liveGraph);
  const verifying = verification !== null && verification !== privacyToken;
  const [verificationDelayed, setVerificationDelayed] = useState(false);
  const [verificationAttempt, retryVerification] = useState(0);
  useEffect(() => {
    setVerificationDelayed(false);
    if (!verifying) return;
    const timer = window.setTimeout(() => setVerificationDelayed(true), 4000);
    return () => window.clearTimeout(timer);
  }, [verifying, verificationAttempt]);
  useEffect(() => {
    if (verification === privacyToken) setVerification(null);
  }, [verification, privacyToken]);
  const buildAssistantTextMessage = (...args: Parameters<typeof rawbuildAssistantTextMessage>) => ({
    ...rawbuildAssistantTextMessage(...args),
    aiPrivacyToken: privacyToken,
  });
  const buildUserTextMessage = (...args: Parameters<typeof rawbuildUserTextMessage>) => ({
    ...rawbuildUserTextMessage(...args),
    aiPrivacyToken: privacyToken,
  });
  const launchAllowed =
    !launchContext.entryId ||
    pastEntries.some((e) => e.id === launchContext.entryId && isAccessibleDiaryEntry(e));
  const [restoredSession] = useState(() => selectAvatarConversation(initialGraph, launchContext));
  const [sessionId] = useState(() => restoredSession?.id ?? generateSecureId('avatar-session'));
  const [sessionCreatedAt] = useState(() => restoredSession?.createdAt ?? Date.now());
  const [chatDraft, setChatDraft] = useState('');
  const [questions, setQuestions] = useState(() => new Map<string, string>());
  const [chatPending, setChatPending] = useState(false);
  const [streamDraft, setStreamDraft] = useState('');
  const streamDraftRef = useRef('');
  const [expandedScope, setExpandedScope] = useState(false);
  const [smallWindow, setSmallWindow] = useState(false);
  const [excludedSources, setExcludedSources] = useState<string[]>([]);
  const [sendLatestOnly, setSendLatestOnly] = useState(false);
  useEffect(() => {
    if (!excludedSources.length) setSendLatestOnly(false);
  }, [excludedSources]);
  const [libraryView, setLibraryView] = useState<'chat' | 'library' | 'insights' | 'changes'>(
    'chat',
  );
  const [focus, setFocus] = useState<{ id: string; token: string } | null>(null);
  const readAtOpen = useRef(initialGraph.readInsights);
  const readingModel = useMemo(
    () =>
      readAvatar(
        pastEntries,
        { ...liveGraph, readInsights: readAtOpen.current },
        privacyToken,
        language === 'en',
        Date.now(),
        future,
      ),
    [pastEntries, liveGraph, privacyToken, language, future],
  );
  const focusedReading =
    focus?.token === privacyToken
      ? readingModel.readings.find((r) => r.id === focus.id)
      : undefined;
  // A question belongs to this reading, never to a plain chat or a different claim.
  const draftId = focusedReading && (focusedReading.feedbackKey ?? focusedReading.id);
  const input = draftId ? (questions.get(draftId) ?? '') : chatDraft;
  const setInput = (value: string) => {
    if (!draftId) return setChatDraft(value);
    setQuestions((previous) => {
      const next = new Map(previous);
      if (value) next.set(draftId, value);
      else next.delete(draftId);
      return next;
    });
  };
  const askReading = (reading: Reading) => {
    setFocus({ id: reading.id, token: privacyToken });
    setLibraryView('chat');
  };
  const [failure, setFailure] = useState<ChatFailure | null>(null);
  // Do not expose the previous authorization's retry even for one render.
  const chatError =
    failure?.kind === 'reply' && failure.privacyToken !== privacyToken ? null : failure;
  const setLocalError = (message: string) => setFailure({ kind: 'local', message });
  const [reliabilityTask, setReliabilityTask] = useState<
    import('../state/avatarReliabilityTasks').AvatarReliabilityTask | null
  >(null);
  const chatController = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      chatController.current?.abort();
    },
    [privacyToken],
  );
  const general = launchContext.mode === 'general';
  const refreshAvatarKnowledge = useCallback(() => {
    void readAvatarOntology()
      .then(setLiveGraph)
      .catch(() => {
        chatController.current?.abort();
        setLocalError(
          t('分身资料核验失败，请重新进入。', 'Avatar verification failed. Please reopen it.'),
        );
      });
  }, [t]);
  useEffect(() => {
    let active = true;
    let generation = 0;
    let needsCheck = verificationAttempt > 0;
    const refresh = async () => {
      const request = ++generation;
      try {
        if (needsCheck) {
          if (document.visibilityState === 'hidden') return;
          const snapshot = await readAvatarConfirmationPreview();
          if (active && request === generation) {
            setLiveGraph(snapshot.graph);
            setVerification(snapshot.privacyToken);
            needsCheck = false;
          }
          return;
        }
        const graph = await readAvatarOntology();
        if (active && request === generation) setLiveGraph(graph);
      } catch {
        if (active && request === generation) {
          chatController.current?.abort();
          setLocalError(
            t('分身资料核验失败，请重新进入。', 'Avatar verification failed. Please reopen it.'),
          );
        }
      }
    };
    const mask = () => {
      needsCheck = true;
      generation++;
      setVerification('');
      chatController.current?.abort();
      setStreamDraft('');
      streamDraftRef.current = '';
    };
    const resume = () => {
      mask();
      if (document.visibilityState !== 'hidden') refreshLocalVault();
    };
    const unsubscribe = subscribeVault(() => {
      void refresh();
    }, mask);
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('pageshow', resume);
    window.addEventListener('focus', resume);
    if (verificationAttempt > 0) resume();
    else void refresh();
    return () => {
      active = false;
      unsubscribe();
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('pageshow', resume);
      window.removeEventListener('focus', resume);
    };
  }, [t, verificationAttempt]);
  const guidanceSources = buildGuidanceSources({
    entries: pastEntries,
    principles,
    actions,
    future,
    graph: liveGraph,
  });
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const chatListRef = useRef<HTMLElement>(null);
  const [assistantTurns, setAssistantTurns] = useState(0);
  const [recallMemories, setRecallMemories] = useState<AvatarRecallMemory[]>(() => {
    const focusedEntry = launchContext.entryId
      ? pastEntries.find((entry) => entry.id === launchContext.entryId)
      : undefined;
    const seed = launchAllowed ? launchContext.query || launchContext.prompt || '' : '';
    const recalled = seed ? selectAvatarRecallMemories(pastEntries, seed) : [];
    if (!focusedEntry || !isAccessibleDiaryEntry(focusedEntry)) return recalled;
    return [
      entryToRecallMemory(focusedEntry),
      ...recalled.filter((memory) => memory.sourceEntryId !== focusedEntry.id),
    ];
  });
  const [understanding, setUnderstanding] = useState<CognitiveObject | null>(null);
  const [choosingCorrection, setChoosingCorrection] = useState(false);
  const correctionIds = useRef<string[]>([]);
  const lastPrivacyToken = useRef(privacyToken);
  useEffect(() => {
    if (lastPrivacyToken.current === privacyToken) return;
    lastPrivacyToken.current = privacyToken;
    setQuestions(new Map());
    setFocus(null);
    setStreamDraft('');
    streamDraftRef.current = '';
    setFailure((current) => (current?.kind === 'reply' ? null : current));
    setUnderstanding(null);
    setChoosingCorrection(false);
    correctionIds.current = [];
  }, [privacyToken]);
  const [storedMessages, setMessages] = useState<ChatMessage[]>(() => {
    const seed = launchAllowed ? launchContext.prompt || launchContext.query : undefined;
    if (launchContext.mode === 'general') {
      const history =
        restoredSession?.messages.filter((message) => message.type !== 'record_preview') ?? [];
      return seed
        ? [
            ...history,
            buildUserTextMessage(seed, {
              id: generateSecureId('msg'),
              createdAt: new Date().toISOString(),
            }),
          ]
        : history;
    }
    const intro = getAvatarIntroMessages({
      isFirstVisit: readAndMarkAvatarIntroFirstVisit(),
      createdAt: new Date().toISOString(),
      createId: () => generateSecureId('msg'),
      mode: launchContext.mode,
      language,
    });
    if (!seed) return intro;
    const options = {
      id: generateSecureId('msg'),
      createdAt: new Date().toISOString(),
    };
    return launchContext.mode === 'review'
      ? [...intro, buildAssistantTextMessage(seed, options)]
      : [...intro, buildUserTextMessage(seed, options)];
  });
  const messages = useMemo(
    () => storedMessages.filter((m) => isAIMessageAllowed(m, pastEntries, privacyToken)),
    [storedMessages, pastEntries, privacyToken],
  );
  const userMessages = useMemo(() => messages.filter((m) => m.role === 'user'), [messages]);
  // A closed details panel still contains the quoted text. Mask the entire
  // reply on the first render after revocation, including its references.
  // Keep the encrypted transcript, evidence indices and user questions intact.
  const displayMessages = useMemo(() => {
    const allowed = new Set(messages);
    return storedMessages.map((message): ChatMessage => {
      if (message.role !== 'assistant' || allowed.has(message)) return message;
      if (
        !general &&
        !message.aiPrivacyToken &&
        !message.references?.length &&
        !message.modelAssistance
      )
        return message;
      return {
        id: message.id,
        created_at: message.created_at,
        role: 'assistant',
        type: 'text',
        content: t('来源已变更，回复已隐藏。', 'Reply hidden because source access changed.'),
      };
    });
  }, [messages, storedMessages, t, general]);
  const chatViewport = useAvatarChatViewport(displayMessages, chatListRef);
  const validRecallMemories = useMemo(() => {
    const current = new Map(
      pastEntries.filter((e) => isAccessibleDiaryEntry(e)).map((e) => [e.id, e]),
    );
    return recallMemories.flatMap((memory) => {
      const entry = current.get(memory.sourceEntryId);
      return entry ? [{ ...entryToRecallMemory(entry), reason: memory.reason }] : [];
    });
  }, [pastEntries, recallMemories]);
  const liveInsight = useMemo(
    () => buildAvatarStructuredInsight(userMessages, validRecallMemories),
    [userMessages, validRecallMemories],
  );
  const references = useMemo<AvatarSourceReference[]>(
    () =>
      validRecallMemories.map((memory) => ({
        entryId: memory.sourceEntryId,
        title: memory.title,
        date: memory.createdAt,
        excerpt: memory.excerpt,
        reason: memory.reason,
      })),
    [validRecallMemories],
  );
  const [saveSession] = useState(createAvatarSessionWriter);
  // Vault refreshes recreate prop arrays. Save only semantic conversation changes,
  // otherwise each write triggers a refresh and queues another identical write.
  const conversationSnapshot = JSON.stringify({
    id: sessionId,
    mode: launchContext.mode,
    context: restoredSession?.context ?? launchContext,
    messages: storedMessages,
    references,
    createdAt: sessionCreatedAt,
  });
  useEffect(() => {
    const conversation = JSON.parse(conversationSnapshot) as Omit<
      import('../types').AvatarSession,
      'updatedAt'
    >;
    if (!conversation.messages.some((message) => message.role === 'user')) return;
    let active = true;
    void saveSession({ ...conversation, updatedAt: Date.now() }).catch((error: unknown) => {
      if (!active) return;
      if (error instanceof StaleAvatarReplyError) {
        // Remove only uncommitted turns from this exact save attempt.
        setMessages((current) =>
          current.filter(
            (m, index) =>
              !(
                error.indices.includes(index) &&
                m.role === 'assistant' &&
                conversation.messages[index]?.id === m.id
              ),
          ),
        );
        return;
      }

      setLocalError(t('聊天记录未能保存，请重试。', 'Could not save the chat. Please retry.'));
    });
    return () => {
      active = false;
    };
  }, [conversationSnapshot, t, saveSession]);

  return {
    initialGraph,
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
    language,
    t,
    liveGraph,
    setLiveGraph,
    privacyToken,
    buildAssistantTextMessage,
    buildUserTextMessage,
    launchAllowed,
    restoredSession,
    sessionId,
    sessionCreatedAt,
    input,
    setInput,
    chatPending,
    setChatPending,
    verifying,
    verificationDelayed,
    retryVerification: () => retryVerification((n) => n + 1),
    streamDraft: lastPrivacyToken.current === privacyToken ? streamDraft : '',
    setStreamDraft,
    streamDraftRef,
    expandedScope,
    setExpandedScope,
    smallWindow,
    setSmallWindow,
    excludedSources,
    setExcludedSources,
    sendLatestOnly,
    setSendLatestOnly,
    readingModel,
    focusedReading,
    askReading,
    setFocus,
    libraryView,
    setLibraryView,
    chatError,
    setFailure,
    reliabilityTask,
    setReliabilityTask,
    chatController,
    general,
    refreshAvatarKnowledge,
    guidanceSources,
    inputRef,
    chatListRef,
    assistantTurns,
    setAssistantTurns,
    recallMemories,
    setRecallMemories,
    understanding,
    setUnderstanding,
    choosingCorrection,
    setChoosingCorrection,
    correctionIds,
    lastPrivacyToken,
    storedMessages,
    setMessages,
    messages,
    userMessages,
    chatViewport,
    validRecallMemories,
    liveInsight,
    references,
    saveSession,
    conversationSnapshot,
  };
}
