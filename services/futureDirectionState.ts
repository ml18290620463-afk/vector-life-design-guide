import { rows } from './vaultBackupNormalization';
import type { DirectionState } from '../types/futureDirection';

export const emptyDirectionState = (): DirectionState => ({
  schemaVersion: 2,
  revision: 0,
  directions: [],
  events: [],
});

/** Validate untrusted persisted and backup data before it enters a transaction. */
export function directionStateFrom(value: unknown): DirectionState {
  if (value === undefined || value === null) return emptyDirectionState();
  const invalid = (): never => {
    throw new Error('未来数据结构或关联无效，请检查备份');
  };
  if (!value || typeof value !== 'object' || Array.isArray(value)) return invalid();
  const state = value as DirectionState;
  if (
    state.schemaVersion !== 2 ||
    !Number.isSafeInteger(state.revision) ||
    state.revision < 0 ||
    !Array.isArray(state.directions) ||
    !Array.isArray(state.events)
  )
    return invalid();
  const text = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
  const time = (v: unknown) =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 8.64e15;
  const statuses = ['active', 'paused', 'completed', 'abandoned'];
  const directionIds = new Set<string>();
  for (const d of state.directions) {
    if (
      !d ||
      !text(d.id) ||
      directionIds.has(d.id) ||
      !text(d.title) ||
      (d.why !== undefined && typeof d.why !== 'string') ||
      !statuses.includes(d.status) ||
      !['allowed', 'private'].includes(d.aiVisibility) ||
      (d.aiConsentAt !== undefined && !time(d.aiConsentAt)) ||
      (d.sourcePrincipleId !== undefined && !text(d.sourcePrincipleId)) ||
      (d.sourceEntryIds !== undefined &&
        (!Array.isArray(d.sourceEntryIds) || !d.sourceEntryIds.every(text))) ||
      !time(d.createdAt) ||
      !time(d.updatedAt) ||
      (d.currentStep !== null &&
        (!d.currentStep || !text(d.currentStep.text) || !time(d.currentStep.updatedAt)))
    )
      return invalid();
    directionIds.add(d.id);
  }
  const eventIds = new Set<string>();
  for (const e of state.events) {
    if (
      !e ||
      !text(e.id) ||
      eventIds.has(e.id) ||
      !directionIds.has(e.directionId) ||
      !time(e.createdAt) ||
      !['advance', 'obstacle', 'pivot'].includes(e.kind) ||
      !text(e.content) ||
      [e.sourceEntryId, e.sourceActionId].some((id) => id !== undefined && !text(id)) ||
      (e.completion !== undefined &&
        (e.kind !== 'advance' ||
          !e.completion ||
          !time(e.completion.stepUpdatedAt) ||
          (e.completion.effect !== undefined && !text(e.completion.effect)))) ||
      (e.legacyEvidence !== undefined &&
        (!e.legacyEvidence ||
          !['completed', 'partial', 'not_completed', 'cancelled'].includes(
            e.legacyEvidence.status,
          ) ||
          !/^\d{4}-\d{2}-\d{2}$/.test(e.legacyEvidence.occurredOn) ||
          (e.legacyEvidence.nextStep !== undefined &&
            !['continue', 'adjust', 'pause', 'end'].includes(e.legacyEvidence.nextStep)))) ||
      (e.blockerType !== undefined &&
        (e.kind !== 'obstacle' ||
          (e.blockerType !== null &&
            !['energy', 'emotion', 'method', 'external'].includes(e.blockerType)))) ||
      [e.previousStep, e.nextStep].some(
        (s) => s !== undefined && s !== null && typeof s !== 'string',
      ) ||
      [e.previousStatus, e.nextStatus].some((s) => s !== undefined && !statuses.includes(s))
    )
      return invalid();
    eventIds.add(e.id);
  }
  if (state.progress !== undefined) {
    if (!Array.isArray(state.progress)) return invalid();
    const ids = new Set([...directionIds, ...eventIds]);
    for (const item of state.progress) {
      if (
        !item ||
        !text(item.id) ||
        ids.has(item.id) ||
        !text(item.title) ||
        !time(item.createdAt) ||
        !time(item.updatedAt) ||
        (item.endedAt !== undefined && !time(item.endedAt)) ||
        !['private', 'allowed'].includes(item.aiVisibility) ||
        (item.aiConsentAt !== undefined && !time(item.aiConsentAt)) ||
        (item.principleIds !== undefined &&
          (!Array.isArray(item.principleIds) ||
            item.principleIds.some((id) => !text(id)) ||
            new Set(item.principleIds).size !== item.principleIds.length)) ||
        !Array.isArray(item.directionIds) ||
        new Set(item.directionIds).size !== item.directionIds.length ||
        !item.directionIds.every((id) => directionIds.has(id)) ||
        !Array.isArray(item.notes)
      )
        return invalid();
      if (
        item.legacyTitles !== undefined &&
        (!Array.isArray(item.legacyTitles) ||
          item.legacyTitles.some(
            (t) =>
              !t ||
              !text(t.id) ||
              !time(t.createdAt) ||
              (t.previousStep !== null && typeof t.previousStep !== 'string') ||
              !text(t.nextStep),
          ))
      )
        return invalid();
      ids.add(item.id);
      for (const n of item.notes) {
        if (
          !n ||
          !text(n.id) ||
          ids.has(n.id) ||
          !text(n.content) ||
          !time(n.createdAt) ||
          !['advance', 'obstacle', 'pivot'].includes(n.kind) ||
          (n.blockerType !== undefined &&
            (n.kind !== 'obstacle' ||
              (n.blockerType !== null &&
                !['energy', 'emotion', 'method', 'external'].includes(n.blockerType)))) ||
          (n.effective !== undefined && typeof n.effective !== 'boolean')
        )
          return invalid();
        ids.add(n.id);
      }
    }
  }
  if (state.archiveOrigins !== undefined) {
    if (
      !state.archiveOrigins ||
      typeof state.archiveOrigins !== 'object' ||
      Array.isArray(state.archiveOrigins)
    )
      return invalid();
    for (const [key, origin] of Object.entries(state.archiveOrigins))
      if (
        !text(key) ||
        !origin ||
        (!directionIds.has(origin.id) &&
          !(origin.kind === 'action' && state.progress?.some((p) => p.id === origin.id))) ||
        !['vision', 'goal', 'action'].includes(origin.kind) ||
        (origin.fingerprint !== undefined && !text(origin.fingerprint)) ||
        !Array.isArray(origin.sourceRefs) ||
        origin.sourceRefs.some((ref) => !ref || !text(ref.source) || !text(ref.id))
      )
        return invalid();
  }
  if (state.legacyArchives !== undefined) {
    if (
      !Array.isArray(state.legacyArchives) ||
      new Set(state.legacyArchives.map((a) => a?.id)).size !== state.legacyArchives.length
    )
      return invalid();
    for (const archive of state.legacyArchives) {
      if (!archive || !text(archive.id) || !Array.isArray(archive.actions)) return invalid();
      validateLegacyFuture(archive.state);
      if (archive.actions.some((a) => !a || !text(a.id) || !text(a.title))) return invalid();
    }
  }
  return structuredClone(state);
}

/** Historical snapshots remain inert, but malformed containers must never enter a backup. */
export function validateLegacyFuture(value: unknown): void {
  const row = value as Record<string, unknown> | null;
  if (
    !row ||
    row.schemaVersion !== 1 ||
    !Number.isSafeInteger(row.revision) ||
    Number(row.revision) < 0
  )
    throw new Error('旧版未来数据格式无效');
  for (const key of [
    'visions',
    'goals',
    'items',
    'events',
    'revisions',
    'closures',
    'receipts',
    'practiceRecords',
    'goalFeedbackRecords',
  ]) {
    const items = row[key];
    if (items === undefined && ['practiceRecords', 'goalFeedbackRecords'].includes(key)) continue;
    rows(items, key === 'receipts' ? 'operationId' : 'id');
  }
}
