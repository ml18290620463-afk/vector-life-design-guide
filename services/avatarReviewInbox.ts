import { reviewExpired } from './avatarReviewExpiry';
import type { AvatarFactKind } from '../server/avatarFactExtraction';
import type {
  CognitiveCategory,
  CognitiveDomain,
  CognitiveObject,
  EvidencedByEdge,
} from '../features/avatar/types';
import type { ActionItem, DiaryEntry, Principle } from '../types';
import type { FutureState } from '../types/future';
import { ontologyPrivacyToken } from './aiPrivacy';
import {
  readAvatarExtractionReceipt,
  type AvatarExtractionEvidence,
} from './avatarExtractionReceipt';
import { AVATAR_ONTOLOGY_KEY, AVATAR_REVIEW_INBOX_KEY } from './avatarOntologyKey';
import { withAvatarSession } from './avatarOntologySessionGuard';
import { avatarOntologyTransaction } from './avatarOntologyTransaction';
import { validateAvatarOntology } from './avatarOntologyValidation';
import {
  applyCognitiveConfirmation,
  inheritConfirmedEvidenceTags,
} from './avatarOntologyConfirmation';
import { computeOntologyEvidenceGate, resolveOntologyEvidence } from './avatarSourceEvidence';
import { memoryStatementKey } from './avatarStatementComparison';
import { DiaryStorageKeys as K } from './diaryStorage';
import { privateKeyTransaction } from './vaultTransaction';

export interface AvatarReviewProposal {
  id: string;
  batchId: string;
  sessionId: string;
  action: 'create_new' | 'reinforce_existing' | 'propose_supersede';
  targetObjectId?: string;
  revisionReason?: string;
  replacesReferenceId?: string;
  kind: AvatarFactKind;
  domain: CognitiveDomain;
  category: CognitiveCategory;
  statement: string;
  evidenceAnchors: AvatarExtractionEvidence[];
  aiPrivacyToken: string;
  status: 'pending' | 'confirmed' | 'rejected';
  createdAt: string;
  decidedAt?: string;
}

export interface AvatarReviewSessionCursor {
  lastUserMessageId: string;
  lastUserMessageCount: number;
  updatedAt: number;
}

export interface AvatarReviewInboxSnapshot {
  schemaVersion: 1;
  revision: number;
  proposals: AvatarReviewProposal[];
  cursors: Record<string, AvatarReviewSessionCursor>;
}

const emptyInbox = (): AvatarReviewInboxSnapshot => ({
  schemaVersion: 1,
  revision: 0,
  proposals: [],
  cursors: {},
});

function parseInbox(raw: unknown): AvatarReviewInboxSnapshot {
  if (!raw || typeof raw !== 'object') return emptyInbox();
  const value = raw as Partial<AvatarReviewInboxSnapshot>;
  if (
    value.schemaVersion !== 1 ||
    !Array.isArray(value.proposals) ||
    !value.cursors ||
    typeof value.cursors !== 'object'
  )
    return emptyInbox();
  return {
    schemaVersion: 1,
    revision: typeof value.revision === 'number' && value.revision >= 0 ? value.revision : 0,
    proposals: structuredClone(value.proposals),
    cursors: structuredClone(value.cursors),
  };
}

function expireInbox(inbox: AvatarReviewInboxSnapshot) {
  const now = Date.now();
  let changed = false;
  for (const proposal of inbox.proposals) {
    if (proposal.status !== 'pending' || !reviewExpired(proposal, now)) continue;
    proposal.status = 'rejected';
    proposal.decidedAt = new Date(now).toISOString();
    changed = true;
  }
  if (changed) inbox.revision++;
  return changed;
}
export async function readAvatarReviewInbox(): Promise<AvatarReviewInboxSnapshot> {
  return withAvatarSession(async (assertCurrent) => {
    const { output } = await privateKeyTransaction(
      AVATAR_REVIEW_INBOX_KEY,
      (values) => {
        assertCurrent();
        return parseInbox(values[AVATAR_REVIEW_INBOX_KEY]);
      },
      true,
    );
    if (!output.proposals.some((p) => p.status === 'pending' && reviewExpired(p))) return output;
    return (
      await privateKeyTransaction(AVATAR_REVIEW_INBOX_KEY, (values) => {
        assertCurrent();
        const latest = parseInbox(values[AVATAR_REVIEW_INBOX_KEY]);
        if (expireInbox(latest)) values[AVATAR_REVIEW_INBOX_KEY] = latest;
        return latest;
      })
    ).output;
  });
}

export async function commitAvatarReviewBatch(args: {
  sessionId: string;
  lastUserMessageId: string;
  lastUserMessageCount: number;
  items: readonly {
    extraction: object;
    domain: CognitiveDomain;
    category: CognitiveCategory;
  }[];
}): Promise<{ inbox: AvatarReviewInboxSnapshot; addedCount: number; batchId: string }> {
  const verified = args.items.slice(0, 3).map((item) => ({
    receipt: readAvatarExtractionReceipt(item.extraction),
    domain: item.domain,
    category: item.category,
  }));
  const batchId = crypto.randomUUID();
  const now = new Date().toISOString();
  return withAvatarSession(async (assertCurrent) => {
    const { output } = await privateKeyTransaction(
      AVATAR_REVIEW_INBOX_KEY,
      (values) => {
        assertCurrent();
        const current = parseInbox(values[AVATAR_REVIEW_INBOX_KEY]);
        const next = structuredClone(current);
        expireInbox(next);
        let addedCount = 0;
        for (const { receipt, domain, category } of verified) {
          const duplicate = next.proposals.some(
            (existing) =>
              existing.status === 'pending' &&
              existing.sessionId === args.sessionId &&
              memoryStatementKey(existing.statement) === memoryStatementKey(receipt.statement),
          );
          if (duplicate) continue;
          next.proposals.unshift({
            id: crypto.randomUUID(),
            batchId,
            sessionId: args.sessionId,
            action: receipt.action ?? 'create_new',
            ...(receipt.targetObjectId ? { targetObjectId: receipt.targetObjectId } : {}),
            ...(receipt.revisionReason ? { revisionReason: receipt.revisionReason } : {}),
            ...(receipt.replacesReferenceId
              ? { replacesReferenceId: receipt.replacesReferenceId }
              : {}),
            kind: receipt.kind,
            domain,
            category,
            statement: receipt.statement,
            evidenceAnchors: structuredClone(receipt.evidenceAnchors),
            aiPrivacyToken: receipt.aiPrivacyToken,
            status: 'pending',
            createdAt: now,
          });
          addedCount += 1;
        }
        next.cursors[args.sessionId] = {
          lastUserMessageId: args.lastUserMessageId,
          lastUserMessageCount: args.lastUserMessageCount,
          updatedAt: Date.now(),
        };
        next.revision += 1;
        values[AVATAR_REVIEW_INBOX_KEY] = next;
        return { inbox: structuredClone(next), addedCount, batchId };
      },
      false,
    );
    return output;
  });
}

export async function decideAvatarReviewProposal(
  proposalId: string,
  decision: 'confirmed' | 'rejected',
): Promise<AvatarReviewInboxSnapshot> {
  return withAvatarSession(async (assertCurrent) => {
    const { output } = await privateKeyTransaction(
      AVATAR_REVIEW_INBOX_KEY,
      (values) => {
        assertCurrent();
        const next = parseInbox(values[AVATAR_REVIEW_INBOX_KEY]);
        const target = next.proposals.find((item) => item.id === proposalId);
        if (!target || target.status !== 'pending') return next;
        target.status = reviewExpired(target) ? 'rejected' : decision;
        target.decidedAt = new Date().toISOString();
        next.revision += 1;
        values[AVATAR_REVIEW_INBOX_KEY] = next;
        return structuredClone(next);
      },
      false,
    );
    return output;
  });
}

/** Atomically verifies a local encrypted inbox proposal against live sources and commits it into the ontology graph. */
export async function confirmAvatarReviewProposal(args: {
  proposalId: string;
  aiVisible: boolean;
  confirmedRevision?: { previousObjectId: string; reason: string };
}): Promise<{ inbox: AvatarReviewInboxSnapshot; objectId: string; becameConfirmed: boolean }> {
  return withAvatarSession((assertCurrent) =>
    avatarOntologyTransaction(
      [AVATAR_REVIEW_INBOX_KEY, AVATAR_ONTOLOGY_KEY, K.entries, K.future, K.actions, K.principles],
      (values) => {
        assertCurrent();
        const inbox = parseInbox(values[AVATAR_REVIEW_INBOX_KEY]);
        const proposal = inbox.proposals.find((item) => item.id === args.proposalId);
        if (!proposal || proposal.status !== 'pending' || reviewExpired(proposal))
          throw new Error('待确认提案已处理或不存在');
        if (proposal.kind === 'goal') throw new Error('行动与目标请通过「送到未来」单独提交');
        if (
          proposal.action === 'propose_supersede' &&
          (!args.confirmedRevision ||
            args.confirmedRevision.previousObjectId !== proposal.targetObjectId ||
            args.confirmedRevision.reason !== proposal.revisionReason)
        ) {
          throw new Error('修订提案必须先对照旧说法后再确认更新');
        }
        const stored = values[AVATAR_ONTOLOGY_KEY];
        validateAvatarOntology(stored);
        const next = structuredClone(stored);
        const entries = (values[K.entries] ?? []) as DiaryEntry[];
        const token = ontologyPrivacyToken(
          stored,
          entries,
          values[K.future] as FutureState | undefined,
          (values[K.actions] ?? []) as ActionItem[],
          (values[K.principles] ?? []) as Principle[],
        );
        const now = new Date().toISOString();
        const id = crypto.randomUUID();
        const edges: EvidencedByEdge[] = proposal.evidenceAnchors.map((anchor) => ({
          id: crypto.randomUUID(),
          schemaVersion: 2,
          type: 'EVIDENCED_BY',
          fromId: id,
          toId: anchor.sourceId,
          createdAt: now,
          sourceKind: 'chat_user_message',
          sessionId: proposal.sessionId,
          userMessageIndex: anchor.userMessageIndex,
          verbatimQuote: anchor.verbatimQuote,
          quoteVerifiedByServer: true,
          sourceOccurredAt: anchor.sourceOccurredAt,
          lastKnownSourceState: 'accessible',
        }));
        if (
          !edges.length ||
          resolveOntologyEvidence(edges, entries, stored.sessions ?? [], Date.now(), token)
            .length !== edges.length
        ) {
          throw new Error('原始用户引文不可访问或已变化，无法确认');
        }
        let resultObjectId: string = id;
        let becameConfirmed = false;
        if (proposal.action === 'reinforce_existing' && proposal.targetObjectId) {
          const target = next.objects.find(
            (item) => item.id === proposal.targetObjectId && item.status === 'confirmed',
          );
          if (!target) throw new Error('同义目标已变化，请重新整理');
          if (target.privacy.aiVisible && !args.aiVisible) {
            throw new Error('仅自己可见的新依据不能直接并入已允许 AI 引用的记忆');
          }
          const fresh = edges.filter(
            (edge) =>
              !next.edges.some(
                (old) =>
                  old.type === 'EVIDENCED_BY' &&
                  old.fromId === target.id &&
                  old.toId === edge.toId &&
                  old.verbatimQuote === edge.verbatimQuote,
              ),
          );
          if (fresh.length) {
            next.edges.push(...fresh.map((edge) => ({ ...edge, fromId: target.id })));
            inheritConfirmedEvidenceTags(next, target.id, fresh, entries, now);
            target.reinforcementCount += fresh.length;
            target.updatedAt = now;
            target.validity.lastVerifiedAt = now;
            target.evidenceGate = computeOntologyEvidenceGate(
              target,
              next.edges.filter(
                (edge): edge is EvidencedByEdge =>
                  edge.type === 'EVIDENCED_BY' && edge.fromId === target.id,
              ),
              entries,
              stored.sessions ?? [],
              Date.now(),
              token,
            );
          }
          resultObjectId = target.id;
          becameConfirmed = true;
        } else {
          const object: CognitiveObject = {
            id,
            schemaVersion: 2,
            domain: proposal.domain,
            category: proposal.category,
            statement: proposal.statement,
            status: 'candidate',
            validity: { mode: 'long_term', validFrom: now },
            privacy: {
              sensitivity: 'normal',
              aiVisible: args.aiVisible,
              traceabilityDegraded: false,
            },
            evidenceGate: computeOntologyEvidenceGate(
              { id, domain: proposal.domain },
              edges,
              entries,
              stored.sessions ?? [],
              Date.now(),
              token,
            ),
            confidenceScore: 0,
            reinforcementCount: 0,
            version: 1,
            lineageId: id,
            origin: 'extracted_from_chat',
            createdAt: now,
            updatedAt: now,
          };
          next.objects.push(object);
          next.edges.push(...edges);
          inheritConfirmedEvidenceTags(next, id, edges, entries, now);
          if (object.evidenceGate.isReadyForConfirmation) {
            applyCognitiveConfirmation(
              next,
              id,
              entries,
              token,
              proposal.action === 'propose_supersede' ? args.confirmedRevision : undefined,
            );
            becameConfirmed = true;
          } else if (proposal.action === 'propose_supersede') {
            throw new Error('修订证据尚未达到确认门槛');
          }
        }
        next.revision += 1;
        validateAvatarOntology(next);
        proposal.status = 'confirmed';
        proposal.decidedAt = now;
        inbox.revision += 1;
        assertCurrent();
        values[AVATAR_ONTOLOGY_KEY] = next;
        values[AVATAR_REVIEW_INBOX_KEY] = inbox;
        return { inbox: structuredClone(inbox), objectId: resultObjectId, becameConfirmed };
      },
      false,
      undefined,
      assertCurrent,
    ),
  );
}
