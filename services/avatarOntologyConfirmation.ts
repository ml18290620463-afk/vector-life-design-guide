import { reviewExpired } from './avatarReviewExpiry';
import type { EvidencedByEdge, ScopedInEdge } from '../features/avatar/types';
import type { DiaryEntry } from '../types';
import type { AvatarOntologySnapshot } from './avatarOntologyStore';
import { isAccessibleDiaryEntry } from './avatarQueryPlan';
import { computeOntologyEvidenceGate, resolveOntologyEvidence } from './avatarSourceEvidence';

export interface CognitiveRevision {
  previousObjectId: string;
  reason?: string;
  triggerRecordId?: string;
}
const fail = (message: string): never => {
  throw new Error(`认知资料校验失败：${message}`);
};

/** Mutates only the transaction's private clone. The caller owns authorization,
 * revision checking and atomic persistence; this function never writes storage. */
export function applyCognitiveConfirmation(
  next: AvatarOntologySnapshot,
  objectId: string,
  entries: DiaryEntry[],
  privacyToken: string,
  revision?: CognitiveRevision,
  now = Date.now(),
): void {
  const object = next.objects.find((item) => item.id === objectId);
  if (!object || object.status !== 'candidate') fail('仅可确认待审核候选');
  const candidate = object!;
  const evidence = next.edges.filter(
    (edge): edge is EvidencedByEdge => edge.type === 'EVIDENCED_BY' && edge.fromId === objectId,
  );
  const sessions = next.sessions ?? [];
  const live = resolveOntologyEvidence(evidence, entries, sessions, now, privacyToken);
  const gate = computeOntologyEvidenceGate(
    candidate,
    evidence,
    entries,
    sessions,
    now,
    privacyToken,
  );
  if (!live.length || live.length !== evidence.length || !gate.isReadyForConfirmation)
    fail('原始证据不可访问或未达到确认门槛');
  candidate.evidenceGate = gate;
  candidate.status = 'confirmed';
  candidate.confirmedAt = new Date(now).toISOString();
  candidate.updatedAt = candidate.confirmedAt;
  candidate.validity.lastVerifiedAt = candidate.confirmedAt;
  // A confirmed preference or tradeoff can be offered as an optional decision
  // guardrail. Keep it disabled until the user explicitly enables it.
  if (
    !candidate.guardrail &&
    (candidate.category === 'preferences_boundaries' || candidate.category === 'choices_tradeoffs')
  ) {
    const tags = next.edges
      .filter((edge) => edge.type === 'SCOPED_IN' && edge.fromId === candidate.id)
      .map((edge) => (edge.type === 'SCOPED_IN' ? edge.tagLabel : ''));
    candidate.guardrail = {
      enabled: false,
      triggerTags: [...new Set(tags)],
      conditionSummary: candidate.statement,
      reminderDirective:
        '对照这条已确认的个人取舍，核对当前条件与过去结果；仅作提醒，不替用户决定。',
    };
  }
  if (revision) {
    if (
      revision.triggerRecordId &&
      !evidence.some(
        (edge) => edge.sourceKind !== 'chat_user_message' && edge.toId === revision.triggerRecordId,
      )
    )
      fail('修订触发记录必须来自已核验的原始证据');
    const previous = next.objects.find((item) => item.id === revision.previousObjectId);
    if (
      !previous ||
      previous.id === candidate.id ||
      previous.status !== 'confirmed' ||
      !previous.confirmedAt ||
      previous.domain !== candidate.domain ||
      previous.category !== candidate.category ||
      previous.statement.trim() === candidate.statement.trim() ||
      next.edges.some((edge) => edge.type === 'SUPERSEDES' && edge.toId === previous.id)
    )
      fail('修订必须指向当前已确认的同类观点');
    const predecessor = previous!;
    // Both status changes and the edge commit together after the new evidence is verified.
    candidate.lineageId = predecessor.lineageId;
    candidate.version = predecessor.version + 1;
    predecessor.status = 'superseded';
    predecessor.updatedAt = candidate.confirmedAt;
    next.edges.push({
      id: crypto.randomUUID(),
      schemaVersion: 2,
      type: 'SUPERSEDES',
      fromId: candidate.id,
      toId: predecessor.id,
      createdAt: candidate.confirmedAt,
      confirmedByUserAt: candidate.confirmedAt,
      revisionReason: revision.reason,
      triggerRecordId: revision.triggerRecordId,
    });
  }
}

export function inheritConfirmedEvidenceTags(
  graph: Pick<AvatarOntologySnapshot, 'sessions' | 'edges'>,
  objectId: string,
  evidence: EvidencedByEdge[],
  entries: DiaryEntry[],
  now: string,
): void {
  const counts = new Map<string, number>();
  for (const edge of evidence) {
    const session = graph.sessions?.find((item) => item.id === edge.sessionId);
    const sourceIds =
      edge.sourceKind === 'chat_user_message'
        ? [
            session?.context.entryId,
            ...(session?.messages[edge.userMessageIndex ?? -1]?.references ?? []).map(
              (ref) => ref.entryId,
            ),
          ]
        : [edge.toId];
    for (const sourceId of new Set(sourceIds.filter((id): id is string => !!id))) {
      const entry = entries.find((item) => item.id === sourceId);
      if (!entry || !isAccessibleDiaryEntry(entry)) continue;
      for (const tag of new Set(entry.tags.map((value) => value.trim()).filter(Boolean)))
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  for (const [tagLabel, evidenceWeight] of counts) {
    const existing = graph.edges.find(
      (edge): edge is ScopedInEdge =>
        edge.type === 'SCOPED_IN' &&
        edge.fromId === objectId &&
        edge.tagLabel === tagLabel &&
        edge.bindingSource === 'inherited_from_evidence',
    );
    if (existing) existing.evidenceWeight += evidenceWeight;
    else
      graph.edges.push({
        id: crypto.randomUUID(),
        schemaVersion: 2,
        type: 'SCOPED_IN',
        fromId: objectId,
        toId: tagLabel,
        createdAt: now,
        tagLabel,
        bindingSource: 'inherited_from_evidence',
        evidenceWeight,
      });
  }
}

/** Merges a staged synonym-reinforcement candidate into its confirmed target only on explicit confirmation. */
export function applyPendingReinforcementConfirmation(
  next: AvatarOntologySnapshot,
  candidateId: string,
  entries: DiaryEntry[],
  privacyToken: string,
  aiVisible?: boolean,
  now = Date.now(),
): void {
  const candidate = next.objects.find((item) => item.id === candidateId);
  if (!candidate || candidate.status !== 'candidate' || !candidate.pendingReinforcement)
    fail('仅可确认待审核证据补充');
  const target = next.objects.find(
    (item) => item.id === candidate.pendingReinforcement!.targetObjectId,
  );
  if (
    !target ||
    target.id === candidate.id ||
    target.status !== 'confirmed' ||
    target.domain !== candidate.domain ||
    target.category !== candidate.category
  )
    fail('同义目标已变化，请重新审核');
  const requestedVisible = aiVisible ?? candidate.privacy.aiVisible;
  if (target.privacy.aiVisible && !requestedVisible)
    fail('仅自己可见的新依据不能直接并入已允许 AI 引用的记忆');
  const candidateEvidence = next.edges.filter(
    (edge): edge is EvidencedByEdge => edge.type === 'EVIDENCED_BY' && edge.fromId === candidateId,
  );
  const sessions = next.sessions ?? [];
  const live = resolveOntologyEvidence(candidateEvidence, entries, sessions, now, privacyToken);
  if (!live.length || live.length !== candidateEvidence.length)
    fail('原始证据不可访问或未达到确认门槛');
  const fresh = candidateEvidence.filter(
    (edge) =>
      !next.edges.some(
        (old) =>
          old.type === 'EVIDENCED_BY' &&
          old.fromId === target.id &&
          old.toId === edge.toId &&
          old.verbatimQuote === edge.verbatimQuote,
      ),
  );
  const confirmedAt = new Date(now).toISOString();
  if (fresh.length) {
    next.edges.push(...fresh.map((edge) => ({ ...edge, fromId: target.id })));
    inheritConfirmedEvidenceTags(next, target.id, fresh, entries, confirmedAt);
    target.reinforcementCount += fresh.length;
    target.updatedAt = confirmedAt;
    target.validity.lastVerifiedAt = confirmedAt;
    target.evidenceGate = computeOntologyEvidenceGate(
      target,
      next.edges.filter(
        (edge): edge is EvidencedByEdge =>
          edge.type === 'EVIDENCED_BY' && edge.fromId === target.id,
      ),
      entries,
      sessions,
      now,
      privacyToken,
    );
  }
  next.objects = next.objects.filter((item) => item.id !== candidateId);
  next.edges = next.edges.filter(
    (edge) =>
      edge.fromId !== candidateId &&
      !(
        edge.type === 'TENSION_WITH' &&
        edge.targetKind === 'cognitive_object' &&
        edge.toId === candidateId
      ),
  );
}

/** Shared review decision executor used by both single-item and batch confirmation transactions. */
export function applyReviewedCandidateDecision(
  next: AvatarOntologySnapshot,
  objectId: string,
  entries: DiaryEntry[],
  privacyToken: string,
  revision?: CognitiveRevision,
  aiVisible?: boolean,
): void {
  const candidate = next.objects.find((item) => item.id === objectId);
  if (candidate?.status === 'candidate' && reviewExpired(candidate)) fail('待确认记忆已过期');
  if (
    candidate?.pendingRevision &&
    revision?.previousObjectId !== candidate.pendingRevision.previousObjectId
  )
    fail('修订候选必须由显式修订确认动作审核');
  if (candidate?.pendingRevision && revision?.reason !== candidate.pendingRevision.reason)
    fail('修订理由已变化，请重新审核');
  if (aiVisible !== undefined && typeof aiVisible !== 'boolean') fail('AI 可见性选择无效');
  if (candidate?.pendingReinforcement) {
    if (revision) fail('证据补充候选不能同时修订观点');
    applyPendingReinforcementConfirmation(next, objectId, entries, privacyToken, aiVisible);
    return;
  }
  applyCognitiveConfirmation(next, objectId, entries, privacyToken, revision);
  if (candidate) delete candidate.pendingRevision;
  if (aiVisible !== undefined) {
    next.objects.find((item) => item.id === objectId)!.privacy.aiVisible = aiVisible;
  }
}
