import type { ActionItem } from '../types';
import type { LegacyFutureState } from '../types/future';
import type { Direction, DirectionState, FutureEvent } from '../types/futureDirection';
import {
  directionStateFrom,
  emptyDirectionState,
  validateLegacyFuture,
} from './futureDirectionState';
import { inferBlockerType } from './futureDirectionDomain';
import { canonical } from './vaultBackupNormalization';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';

export const emptyFutureState = emptyDirectionState;
export const localDate = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
/** Deterministic v1 migration. Unrepresentable OKR metadata stays in a local-only archive. */
export function stateFrom(value: unknown, actions: ActionItem[] = []): DirectionState {
  if ((!value && !actions.length) || (value as DirectionState | undefined)?.schemaVersion === 2)
    return directionStateFrom(value);
  value ??= {
    schemaVersion: 1,
    revision: 0,
    visions: [],
    goals: [],
    items: [],
    events: [],
    revisions: [],
    closures: [],
    receipts: [],
  };
  const old = structuredClone(value) as LegacyFutureState;
  validateLegacyFuture(old);
  const state = emptyDirectionState();
  state.revision = old.revision;
  const status = (s: string): Direction['status'] =>
    s === 'ended' || s === 'abandoned'
      ? 'abandoned'
      : s === 'archived'
        ? 'paused'
        : s === 'completed' || s === 'paused'
          ? s
          : 'active';
  const add = (
    id: string,
    title: string,
    row: { status: string; createdAt: number; updatedAt: number; aiVisibility?: string },
    why?: string,
  ) => {
    state.directions.push({
      id,
      title,
      why,
      status: status(row.status),
      currentStep: null,
      aiVisibility: row.aiVisibility === 'allowed' ? 'allowed' : 'private',
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });
  };
  for (const v of old.visions) add(v.id, v.text, v);
  for (const g of old.goals) {
    const parent = old.visions.find((v) => v.id === g.visionId);
    if (g.visionId && !parent) throw new Error('旧版目标关联缺失');
    add(
      g.id,
      g.title,
      {
        ...g,
        aiVisibility: parent && parent.aiVisibility !== 'allowed' ? 'private' : g.aiVisibility,
      },
      parent?.text,
    );
  }
  for (const a of actions) {
    const parent = state.directions.find((d) => d.id === a.goalId);
    if (a.goalId && !parent) throw new Error('旧版行动关联缺失');
    add(
      a.id,
      a.title,
      {
        ...a,
        updatedAt: a.updatedAt ?? a.createdAt,
        aiVisibility: parent && parent.aiVisibility !== 'allowed' ? 'private' : a.aiVisibility,
      },
      parent?.title,
    );
    const d = state.directions.at(-1)!;
    d.sourceEntryIds = [
      ...new Set(
        [a.sourceEntryId, a.resultEntryId, ...(a.evidenceEntryIds ?? [])].filter(
          (id): id is string => !!id,
        ),
      ),
    ];
    if (d.status === 'active') d.currentStep = { text: a.title, updatedAt: d.updatedAt };
  }
  const append = (event: FutureEvent) => state.events.push(event);
  for (const e of old.events) {
    const g = old.goals.find((g) => g.id === e.goalId);
    if (!g) throw new Error('旧版成果关联缺失');
    if (e.status !== 'valid') continue;
    const content =
      e.value.kind === 'narrative'
        ? e.value.note
        : `${e.value.amount} ${g.measurement.kind === 'quantity' ? g.measurement.unit : ''}`.trim();
    const obstacle = e.actionFeedback && e.actionFeedback.status !== 'completed';
    append({
      id: e.id,
      directionId: e.goalId,
      createdAt: e.createdAt,
      kind: obstacle ? 'obstacle' : 'advance',
      content,
      ...(obstacle ? { blockerType: inferBlockerType(content) } : {}),
      sourceEntryId: e.sourceEntryId,
      sourceActionId: e.sourceActionId,
      legacyEvidence: { status: e.actionFeedback?.status ?? 'completed', occurredOn: e.occurredOn },
    });
  }
  for (const p of old.practiceRecords ?? []) {
    const directionId = state.directions.find((d) => d.id === p.actionId)?.id ?? p.goalId;
    if (!directionId) continue;
    const content =
      p.note.trim() ||
      p.actionTitle ||
      actions.find((a) => a.id === p.actionId)?.title ||
      '历史行动';
    const kind = p.status === 'completed' ? 'advance' : 'obstacle';
    append({
      id: `practice:${p.id}`,
      directionId,
      createdAt: p.createdAt,
      kind,
      content,
      sourceEntryId: p.pastEntryId,
      sourceActionId: p.actionId,
      legacyEvidence: { status: p.status, occurredOn: p.occurredOn, nextStep: p.nextStep },
      ...(kind === 'obstacle' ? { blockerType: inferBlockerType(content) } : {}),
    });
  }
  for (const f of old.goalFeedbackRecords ?? [])
    append({
      id: `feedback:${f.id}`,
      directionId: f.goalId,
      kind: 'pivot',
      content: f.note.trim() || f.nextStep || f.decision,
      createdAt: f.createdAt,
    });
  state.archiveOrigins = old.archiveOrigins;
  state.legacyArchives = [
    {
      id: bytesToHex(sha256(new TextEncoder().encode(canonical([old, actions])))),
      state: old,
      actions: structuredClone(actions),
    },
  ];
  return directionStateFrom(state);
}
