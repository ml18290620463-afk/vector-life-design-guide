import { useAvatarLanguage } from '../../../hooks/useSharedLanguage';
import { aiPrivacyToken, isAIMessageAllowed } from '../../../services/aiPrivacy';




import {
  isAccessibleDiaryEntry,
} from '../../../services/avatarQueryPlan';


import { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildGuidanceSources,
} from '../../../services/avatarGuidance';
import { generateSecureId } from '../../../services/idGenerator';
import {
  buildAvatarStructuredInsight,
  selectAvatarRecallMemories,
} from '../../now/state/nowRules';
import type { AvatarRecallMemory } from '../../now/state/nowRules';
import {
  entryToRecallMemory,
  buildAssistantTextMessage as rawbuildAssistantTextMessage,
  buildRecordPreviewMessage as rawbuildRecordPreviewMessage,
  buildUserTextMessage as rawbuildUserTextMessage,
  getAvatarIntroMessages,
  readAndMarkAvatarIntroFirstVisit,
} from '../state/avatarChatRules';
import type { ChatMessage, RecordPreviewPayload } from '../../now/types/now';
import type {
  AvatarSourceReference,
  CognitiveObject,
} from '../types';
import {
  readAvatarOntology,
  type AvatarOntologySnapshot,
} from '../../../services/avatarOntologyStore';
import {
  createAvatarSessionWriter,
  selectAvatarConversation,
} from '../../../services/avatarOntologySessions';
import { subscribeVault } from '../../../services/vaultTransaction';
import { useAvatarChatViewport } from '../hooks/useAvatarChatViewport';
import type { AvatarChatPageProps } from './avatarChatPageTypes';
export function useAvatarChatState({
  initialGraph,
  draft,
  setDraft,
  pastEntries,
  principles = [],
  actions = [],
  future,
  onNavigateModule,
  sending,
  mobileShell = false,
  onBack,
  onRouteChange,
  onSend,
  showToast,
  launchContext = { mode: 'capture', source: 'now' },
  onSelectEntry,
}: AvatarChatPageProps & { initialGraph: AvatarOntologySnapshot }) {
  const { language, t } = useAvatarLanguage();
  const [liveGraph, setLiveGraph] = useState(initialGraph);
  const privacyToken = aiPrivacyToken(pastEntries, future, actions, principles, liveGraph);
  const buildAssistantTextMessage = (...args: Parameters<typeof rawbuildAssistantTextMessage>) => ({
    ...rawbuildAssistantTextMessage(...args),
    aiPrivacyToken: privacyToken,
  });
  const buildUserTextMessage = (...args: Parameters<typeof rawbuildUserTextMessage>) => ({
    ...rawbuildUserTextMessage(...args),
    aiPrivacyToken: privacyToken,
  });
  const buildRecordPreviewMessage = (...args: Parameters<typeof rawbuildRecordPreviewMessage>) => ({
    ...rawbuildRecordPreviewMessage(...args),
    aiPrivacyToken: privacyToken,
  });
  const launchAllowed =
    !launchContext.entryId ||
    pastEntries.some((e) => e.id === launchContext.entryId && isAccessibleDiaryEntry(e));
  const [restoredSession] = useState(() => selectAvatarConversation(initialGraph, launchContext));
  const [sessionId] = useState(() => restoredSession?.id ?? generateSecureId('avatar-session'));
  const [sessionCreatedAt] = useState(() => restoredSession?.createdAt ?? Date.now());
  const [input, setInput] = useState('');
  const [chatPending, setChatPending] = useState(false);
  const [streamDraft, setStreamDraft] = useState('');
  const streamDraftRef = useRef('');
  const [expandedScope, setExpandedScope] = useState(false);
  const [smallWindow, setSmallWindow] = useState(false);
  const [excludedSources, setExcludedSources] = useState<string[]>([]);
  const [libraryView, setLibraryView] = useState<'chat' | 'library'>('chat');
  const [chatError, setChatError] = useState('');
  const [semanticRecallEnabled, setSemanticRecallEnabled] = useState(
    () => localStorage.getItem('vector-semantic-recall-enabled') === 'true',
  );
  const [semanticRecallStatus, setSemanticRecallStatus] = useState<'idle' | 'loading' | 'ready' | 'failed'>('idle');
  const [reliabilityTask, setReliabilityTask] = useState<
    import('../state/avatarReliabilityTasks').AvatarReliabilityTask | null
  >(null);
  const chatController = useRef<AbortController | null>(null);
  const semanticController = useRef<AbortController | null>(null);
  const failedChat = useRef<ChatMessage[] | null>(null);
  useEffect(() => () => {
    chatController.current?.abort();
    semanticController.current?.abort();
  }, [privacyToken]);
  const general = launchContext.mode === 'general';
  const refreshAvatarKnowledge = () => {
    void readAvatarOntology()
      .then(setLiveGraph)
      .catch(() => {
        chatController.current?.abort();
        setChatError(
          t('分身资料核验失败，请重新进入。', 'Avatar verification failed. Please reopen it.'),
        );
      });
  };
  useEffect(() => {
    let active = true;
    let generation = 0;
    const refresh = async () => {
      const request = ++generation;
      try {
        const graph = await readAvatarOntology();
        if (active && request === generation) setLiveGraph(graph);
      } catch {
        if (active && request === generation) {
          chatController.current?.abort();
          setChatError(
            t('分身资料核验失败，请重新进入。', 'Avatar verification failed. Please reopen it.'),
          );
        }
      }
    };
    const unsubscribe = subscribeVault(() => {
      void refresh();
    });
    void refresh();
    return () => {
      active = false;
      unsubscribe();
    };
  }, [t]);
  const guidanceSources = buildGuidanceSources({
    entries: pastEntries,
    principles,
    actions,
    future,
    graph: liveGraph,
  });
  const inputRef = useRef<HTMLInputElement>(null);
  const chatListRef = useRef<HTMLElement>(null);
  const [followupRound, setFollowupRound] = useState(0);
  const [assistantTurns, setAssistantTurns] = useState(0);
  const [preview, setPreview] = useState<RecordPreviewPayload | null>(null);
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
  const [generating, setGenerating] = useState(false);
  const lastPrivacyToken = useRef(privacyToken);
  useEffect(() => {
    if (lastPrivacyToken.current === privacyToken) return;
    lastPrivacyToken.current = privacyToken;
    failedChat.current = null;
    setPreview(null);
    setUnderstanding(null);
    setChoosingCorrection(false);
    correctionIds.current = [];
    setChatError(
      t(
        '记录权限已变化，历史对话保留在本机，后续回答将使用新的授权范围。',
        'Record permissions changed. Local chat history is retained; future replies use the new permissions.',
      ),
    );
  }, [privacyToken, t]);
  const [storedMessages, setMessages] = useState<ChatMessage[]>(() => {
    const seed = launchAllowed ? launchContext.prompt || launchContext.query : undefined;
    if (launchContext.mode === 'general') {
      const history = restoredSession?.messages ?? [];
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
  const chatViewport = useAvatarChatViewport(storedMessages, chatListRef);
  const validRecallMemories = useMemo(() => {
    const existingIds = new Set(
      pastEntries.filter((e) => isAccessibleDiaryEntry(e)).map((entry) => entry.id),
    );
    return recallMemories.filter((memory) => existingIds.has(memory.sourceEntryId));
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
    void saveSession({ ...conversation, updatedAt: Date.now() }).catch(() => {
      if (active)
        setChatError(t('聊天记录未能保存，请重试。', 'Could not save the chat. Please retry.'));
    });
    return () => {
      active = false;
    };
  }, [conversationSnapshot, t, saveSession]);

  return { initialGraph, draft, setDraft, pastEntries, principles, actions, future, onNavigateModule, sending, mobileShell, onBack, onRouteChange, onSend, showToast, launchContext, onSelectEntry, language, t, liveGraph, setLiveGraph, privacyToken, buildAssistantTextMessage, buildUserTextMessage, buildRecordPreviewMessage, launchAllowed, restoredSession, sessionId, sessionCreatedAt, input, setInput, chatPending, setChatPending, streamDraft, setStreamDraft, streamDraftRef, expandedScope, setExpandedScope, smallWindow, setSmallWindow, excludedSources, setExcludedSources, libraryView, setLibraryView, chatError, setChatError, semanticRecallEnabled, setSemanticRecallEnabled, semanticRecallStatus, setSemanticRecallStatus, reliabilityTask, setReliabilityTask, chatController, semanticController, failedChat, general, refreshAvatarKnowledge, guidanceSources, inputRef, chatListRef, followupRound, setFollowupRound, assistantTurns, setAssistantTurns, preview, setPreview, recallMemories, setRecallMemories, understanding, setUnderstanding, choosingCorrection, setChoosingCorrection, correctionIds, generating, setGenerating, lastPrivacyToken, storedMessages, setMessages, messages, userMessages, chatViewport, validRecallMemories, liveInsight, references, saveSession, conversationSnapshot };
}
