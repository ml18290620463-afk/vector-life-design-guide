import type { DiaryEntry, PatternPrincipleLink, Principle } from '../types';
import { getDiaryStorageKeys } from './diaryStorage';
import { sanitizePrinciple } from './diaryDataRead';
import { applyPrincipleFeedback, applyPrincipleFeedbackToLinks } from './experienceFeedback';
import { currentPrincipleIds, isPrincipleRevisionKind, revisionLineage } from './principleRevision';
import { reviseFutureSources } from './futureRepository';
import { revisePrincipleDrafts } from './futureDraftRepository';
import { FUTURE_DRAFT_KEY } from './privateDraftKey';
import { storedArray } from './vaultLegacyRead';
import { vaultTransaction } from './vaultTransaction';

const conflictingRevision = () => new Error('原则已在其他页面更新，请重新读取后重试');
function checkedLineage(principles: Principle[], id: string) {
  const latest = currentPrincipleIds(principles);
  const line = revisionLineage(principles, id);
  if (!line.length || line.some((p) => latest.get(p.id) !== id)) throw conflictingRevision();
  return new Set(line.map((p) => p.id));
}

function revokeHistory(rows: Principle[], ids: Set<string>, head: Principle, previous: Principle) {
  // Reallowing a principle after importing an old backup grants access to
  // the version selected by the user, never to its previously revoked history.
  if (head.aiVisibility === 'allowed' && previous.aiVisibility === 'allowed') return rows;
  return rows.map((p) =>
    p.id !== head.id && ids.has(p.id) && p.aiVisibility === 'allowed'
      ? {
          ...p,
          aiVisibility: 'private' as const,
          aiConsentAt: Math.max(head.aiConsentAt ?? Date.now(), (p.aiConsentAt ?? 0) + 1),
        }
      : p,
  );
}

function revisionKeys(keys: ReturnType<typeof getDiaryStorageKeys>) {
  return [keys.principles, keys.patternPrincipleLinks, keys.future, keys.actions, FUTURE_DRAFT_KEY];
}

/** Principle feedback and its link validation are one commit, including after a retry. */
export async function commitPrincipleUpdate(
  updated: Principle,
  baseline: Principle[],
  fallbackLinks: PatternPrincipleLink[],
  userId?: string,
) {
  const keys = getDiaryStorageKeys(userId);
  return vaultTransaction([keys.principles, keys.patternPrincipleLinks, keys.entries], (values) => {
    const principles = (
      storedArray<Principle>(values[keys.principles], keys.principles) ?? baseline
    ).map(sanitizePrinciple);
    let links =
      (values[keys.patternPrincipleLinks] as PatternPrincipleLink[] | undefined) ?? fallbackLinks;
    const current = principles.find((item) => item.id === updated.id);
    if (!current) throw new Error('这条原则已被移除，请重新选择');
    const ids = checkedLineage(principles, updated.id);
    const original = baseline.find((item) => item.id === updated.id);
    const newFeedbackIds = (updated.appliedFeedbackEntryIds ?? []).filter(
      (id) => !original?.appliedFeedbackEntryIds?.includes(id),
    );
    let next = updated;
    if (newFeedbackIds.length) {
      // Derive increments from committed results, never from an outdated UI counter.
      const entries = (values[keys.entries] as DiaryEntry[] | undefined) ?? [];
      next = current;
      for (const id of newFeedbackIds) {
        if (current.appliedFeedbackEntryIds?.includes(id)) continue;
        const feedback = entries
          .find((entry) => entry.id === id)
          ?.principleFeedback?.find((item) => item.principleId === updated.id);
        if (!feedback) throw new Error('未找到已保存的反馈记录，请重新读取后重试');
        next = applyPrincipleFeedback(next, feedback.outcome, feedback.createdAt, id);
        links = applyPrincipleFeedbackToLinks(
          links,
          updated.id,
          feedback.outcome,
          feedback.createdAt,
        );
      }
    } else {
      const same = (a: Principle | undefined, b: Principle | undefined) =>
        JSON.stringify(a && sanitizePrinciple(a)) === JSON.stringify(b && sanitizePrinciple(b));
      if (!same(current, original) && !same(current, updated))
        throw new Error('原则已在其他页面更新，请重新读取后重试');
      const outcome =
        (updated.helpfulCount ?? 0) > (current.helpfulCount ?? 0)
          ? 'helpful'
          : (updated.partialCount ?? 0) > (current.partialCount ?? 0)
            ? 'partial'
            : null;
      if (outcome)
        links = applyPrincipleFeedbackToLinks(links, updated.id, outcome, updated.lastFeedbackAt);
    }
    const saved = revokeHistory(
      principles.map((item) => (item.id === updated.id ? next : item)),
      ids,
      next,
      current,
    );
    values[keys.principles] = saved;
    values[keys.patternPrincipleLinks] = links;
    return { principles: saved, links };
  });
}

/**
 * Revisions keep the original record intact and add a successor in one vault
 * transaction, so a concurrent edit cannot silently rewrite history.
 */
export async function commitPrincipleRevision(
  original: Principle,
  successor: Principle,
  baseline: Principle[],
  fallbackLinks: PatternPrincipleLink[],
  userId?: string,
) {
  const keys = getDiaryStorageKeys(userId);
  return vaultTransaction(revisionKeys(keys), (values) => {
    const principles = (
      storedArray<Principle>(values[keys.principles], keys.principles) ?? baseline
    ).map(sanitizePrinciple);
    const current = principles.find((item) => item.id === original.id);
    if (!current) throw new Error('这条原则已被移除，请重新选择');
    if (JSON.stringify(sanitizePrinciple(current)) !== JSON.stringify(sanitizePrinciple(original)))
      throw new Error('原则已在其他页面更新，请重新读取后重试');
    if (principles.some((item) => item.id === successor.id))
      throw new Error('原则版本已存在，请重试');

    const ids = checkedLineage(principles, original.id);
    const savedSuccessor = sanitizePrinciple(successor);
    if (
      savedSuccessor.supersedesPrincipleId !== original.id ||
      !isPrincipleRevisionKind(savedSuccessor.revisionKind)
    )
      throw conflictingRevision();
    reviseFutureSources(values, ids, savedSuccessor.id);
    revisePrincipleDrafts(values, ids, savedSuccessor.id);
    const links =
      (values[keys.patternPrincipleLinks] as PatternPrincipleLink[] | undefined) ?? fallbackLinks;
    const revisionLinks = links
      .filter((link) => link.principleId === original.id && link.status !== 'inactive')
      .map((link) => ({
        ...link,
        id: `${link.id}-revision-${savedSuccessor.id}`,
        principleId: savedSuccessor.id,
        createdAt: savedSuccessor.revisedAt ?? Date.now(),
        updatedAt: savedSuccessor.revisedAt ?? Date.now(),
      }));
    const saved = [savedSuccessor, ...revokeHistory(principles, ids, savedSuccessor, current)];
    values[keys.principles] = saved;
    values[keys.patternPrincipleLinks] = [...revisionLinks, ...links];
    return { principles: saved, links: [...revisionLinks, ...links] };
  });
}

// Deleting a revision head must never reactivate the previous wording or consent.
// Reject a stale selection, a fork or a changed history before touching any source.
export async function commitPrincipleDeletion(
  id: string,
  baseline: Principle[],
  fallbackLinks: PatternPrincipleLink[],
  userId?: string,
) {
  const keys = getDiaryStorageKeys(userId);
  return vaultTransaction(revisionKeys(keys), (values) => {
    const principles = (
      storedArray<Principle>(values[keys.principles], keys.principles) ?? baseline
    ).map(sanitizePrinciple);
    const ids = checkedLineage(principles, id);
    if (
      JSON.stringify(revisionLineage(principles, id)) !==
      JSON.stringify(revisionLineage(baseline, id).map(sanitizePrinciple))
    )
      throw conflictingRevision();
    const now = Date.now();
    const links = (
      storedArray<PatternPrincipleLink>(
        values[keys.patternPrincipleLinks],
        keys.patternPrincipleLinks,
      ) ?? fallbackLinks
    ).map((link) =>
      ids.has(link.principleId) ? { ...link, status: 'inactive' as const, updatedAt: now } : link,
    );
    reviseFutureSources(values, ids);
    revisePrincipleDrafts(values, ids);
    const saved = principles.filter((p) => !ids.has(p.id));
    values[keys.principles] = saved;
    values[keys.patternPrincipleLinks] = links;
    return { principles: saved, links };
  });
}
