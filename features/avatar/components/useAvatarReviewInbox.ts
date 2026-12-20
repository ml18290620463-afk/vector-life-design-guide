import { useCallback, useEffect, useState } from 'react';
import {
  commitAvatarReviewBatch,
  confirmAvatarReviewProposal,
  decideAvatarReviewProposal,
  readAvatarReviewInbox,
  type AvatarReviewInboxSnapshot,
} from '../../../services/avatarReviewInbox';
import { subscribeVault } from '../../../services/vaultTransaction';
import type { ChatMessage } from '../../../types/avatarChat';
import { extractAvatarFacts, type AvatarMemoryExtractionReference } from '../api/avatar';
import { modelError } from '../api/avatarModel';
import { resolveCognitiveCategory } from '../hooks/useAvatarMemoryCapture';

export function useAvatarReviewInbox({
  sessionId,
  storedMessages,
  userMessages,
  avatarMemoryReferences,
  prepareExtraction,
  onRefreshKnowledge,
}: {
  sessionId: string;
  storedMessages: ChatMessage[];
  userMessages: ChatMessage[];
  avatarMemoryReferences: AvatarMemoryExtractionReference[];
  prepareExtraction: (messages: ChatMessage[]) => Promise<unknown>;
  onRefreshKnowledge: () => void;
}) {
  const [inbox, setInbox] = useState<AvatarReviewInboxSnapshot>({
    schemaVersion: 1,
    revision: 0,
    proposals: [],
    cursors: {},
  });
  const [batch, setBatch] = useState<string | null>(null);
  const [organizing, setOrganizing] = useState(false);
  const [disclosureOpen, setDisclosureOpen] = useState(false);
  const [statusNotice, setStatusNotice] = useState('');
  const [errorNotice, setErrorNotice] = useState('');

  const reloadInbox = useCallback(() => {
    void readAvatarReviewInbox()
      .then(setInbox)
      .catch(() => {});
  }, []);

  useEffect(() => {
    reloadInbox();
    return subscribeVault(reloadInbox);
  }, [reloadInbox]);

  const latestUserMessage = userMessages.at(-1);
  const cursor = inbox.cursors[sessionId];
  const hasUnorganizedMessages = Boolean(
    latestUserMessage && cursor?.lastUserMessageId !== latestUserMessage.id,
  );
  const pendingProposals = inbox.proposals.filter((item) => item.status === 'pending');

  // Clear stale "no new memories" notice as soon as the user sends a newer message.
  useEffect(() => {
    if (hasUnorganizedMessages) {
      setStatusNotice('');
      setErrorNotice('');
    }
  }, [hasUnorganizedMessages, latestUserMessage?.id]);

  const organizeConversation = useCallback(async () => {
    if (organizing || !latestUserMessage) return;
    setOrganizing(true);
    setDisclosureOpen(false);
    setStatusNotice('');
    setErrorNotice('');
    try {
      await prepareExtraction(storedMessages);
      const candidates = await extractAvatarFacts(storedMessages, avatarMemoryReferences);
      const items = candidates.map((candidate) => ({
        extraction: candidate,
        domain:
          candidate.kind === 'pattern_candidate'
            ? ('my_understanding' as const)
            : ('about_me' as const),
        category: resolveCognitiveCategory(candidate),
      }));
      const {
        inbox: updated,
        addedCount,
        batchId,
      } = await commitAvatarReviewBatch({
        sessionId,
        lastUserMessageId: latestUserMessage.id,
        lastUserMessageCount: userMessages.length,
        items,
      });
      setInbox(updated);
      setBatch(addedCount ? batchId : null);
      setStatusNotice(addedCount ? '' : '已整理，暂无新记忆');
    } catch (error) {
      const code = error instanceof Error ? error.message : 'memory_extraction_failed';
      setErrorNotice(
        code === 'memory_extraction_failed' ? '暂时无法整理本段记忆，请稍后重试' : modelError(code),
      );
    } finally {
      setOrganizing(false);
    }
  }, [
    avatarMemoryReferences,
    latestUserMessage,
    organizing,
    prepareExtraction,
    sessionId,
    storedMessages,
    userMessages.length,
  ]);

  const confirmProposal = useCallback(
    async (
      proposalId: string,
      aiVisible: boolean,
      confirmedRevision?: { previousObjectId: string; reason: string },
    ) => {
      const result = await confirmAvatarReviewProposal({
        proposalId,
        aiVisible,
        confirmedRevision,
      });
      setInbox(result.inbox);
      onRefreshKnowledge();
      return result;
    },
    [onRefreshKnowledge],
  );

  const rejectProposal = useCallback(async (proposalId: string) => {
    const updated = await decideAvatarReviewProposal(proposalId, 'rejected');
    setInbox(updated);
  }, []);

  return {
    inbox,
    pendingProposals,
    activeProposals: pendingProposals.filter((p) => p.batchId === batch),
    closeReview: () => setBatch(null),
    reloadInbox,
    hasUnorganizedMessages,
    organizing,
    disclosureOpen,
    setDisclosureOpen,
    statusNotice,
    errorNotice,
    organizeConversation,
    confirmProposal,
    rejectProposal,
  };
}
