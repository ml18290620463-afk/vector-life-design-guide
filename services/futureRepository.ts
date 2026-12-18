import type { AvatarMemorySourceRef } from '../features/avatar/types';
import type { ActionItem, Principle } from '../types';
import { currentPrinciples } from './principleRevision';
import type { Direction, DirectionState, DirectionStatus } from '../types/futureDirection';
import { emptyFutureState, localDate, stateFrom } from './futureDomain';
import { isAuthoredNote, makeDirectionEvent, classifyDirectionNote } from './futureDirectionDomain';
import * as commands from './futureDirectionCommands';
import { DiaryStorageKeys as K } from './diaryStorage';
import { generateSecureId } from './idGenerator';
import { vaultTransaction, VaultLockedError } from './vaultTransaction';
import type { Progress } from '../types/futureDirection';
import {
  addProgress,
  changeProgress,
  independentProgress,
  linkDirection,
  type ProgressChange,
} from './futureProgress';
import { removeDirectionDrafts, removeProgressDrafts } from './futureDraftRepository';
import { FUTURE_DRAFT_KEY } from './privateDraftKey';
import { scrubFutureSources } from './futureSourceErasure';
import { storedArray, withLegacyValue } from './vaultLegacyRead';
export { emptyFutureState, localDate, stateFrom };
const keys = [K.future, K.actions, K.passwordHash];
const read = (values: Record<string, unknown>) =>
  stateFrom(
    withLegacyValue(values[K.future], K.future),
    storedArray<ActionItem>(values[K.actions], K.actions) ?? [],
  );
export async function readFutureSnapshot() {
  return migrateFuture()
    .then(() =>
      vaultTransaction(
        keys,
        (values) => ({
          state: read(values),
          actions: storedArray<ActionItem>(values[K.actions], K.actions) ?? [],
          protectedVault: false,
        }),
        true,
      ),
    )
    .catch((error: unknown) => {
      if (error instanceof VaultLockedError)
        return { state: emptyFutureState(), actions: [], protectedVault: true };
      throw error;
    });
}
function command<T>(fn: (state: DirectionState) => T) {
  return vaultTransaction(keys, (values) => {
    const state = read(values);
    const result = fn(state);
    state.revision++;
    values[K.future] = stateFrom(state);
    return result;
  });
}
/** Explicitly persist migration inside the same guarded/encrypted transaction as writes. */
export async function migrateFuture() {
  const needed = await vaultTransaction(
    keys,
    (values) => {
      const raw = withLegacyValue(values[K.future], K.future) as DirectionState | undefined;
      return (
        raw?.schemaVersion !== 2 &&
        (!!raw || !!storedArray<ActionItem>(values[K.actions], K.actions)?.length)
      );
    },
    true,
  );
  if (needed)
    await vaultTransaction(keys, (values) => {
      values[K.future] = read(values);
    });
}
export class DirectionChangedError extends Error {
  constructor() {
    super('方向已更新，请重新打开');
  }
}
function checkDirection(state: DirectionState, id: string, expectedUpdatedAt?: number) {
  const current = state.directions.find((d) => d.id === id);
  if (!current || (expectedUpdatedAt !== undefined && current.updatedAt !== expectedUpdatedAt))
    throw new DirectionChangedError();
}
export const saveDirection = (
  input: Pick<Direction, 'title' | 'aiVisibility'> &
    Partial<Pick<Direction, 'id' | 'why' | 'sourceEntryIds' | 'sourcePrincipleId'>> & {
      nextStep?: string;
      progressIds?: string[];
    },
  expectedUpdatedAt?: number,
) =>
  command((state) => {
    if (input.id) checkDirection(state, input.id, expectedUpdatedAt);
    const result = commands.putDirection(
      state,
      { ...input, id: input.id ?? generateSecureId('direction') },
      Date.now(),
    );
    if (input.sourcePrincipleId) result.sourcePrincipleId = input.sourcePrincipleId;
    if (input.sourceEntryIds) result.sourceEntryIds = [...input.sourceEntryIds];
    if (!input.id && input.progressIds?.length) linkDirection(state, result.id, input.progressIds);
    const next = input.nextStep?.trim();
    if (next && next !== result.currentStep?.text)
      commands.adjustCurrentStep(state, result.id, next, eventInput());
    return state.directions.find((d) => d.id === result.id)!;
  });
export const deleteDirection = (id: string, expectedUpdatedAt?: number) =>
  vaultTransaction([...keys, FUTURE_DRAFT_KEY], (values) => {
    const state = read(values);
    checkDirection(state, id, expectedUpdatedAt);
    const eventIds = state.events
      .filter((event) => event.directionId === id)
      .map((event) => event.id);
    linkDirection(state, id, []);
    commands.removeDirection(state, id);
    removeDirectionDrafts(values, id, eventIds);
    state.revision++;
    values[K.future] = stateFrom(state);
  });
export const createProgress = (
  title: string,
  ids: string[] = [],
  first?: string,
  newDirection?: string,
) =>
  command((state) => {
    const directionIds = [...ids];
    if (newDirection?.trim())
      directionIds.push(
        commands.putDirection(
          state,
          { id: generateSecureId('direction'), title: newDirection, aiVisibility: 'private' },
          Date.now(),
        ).id,
      );
    return addProgress(state, title, directionIds, first);
  });
/** Link the current principle and an existing action atomically. Stale choices must not resurrect a deleted source. */
export function setProgressPrinciple(
  expected: Progress,
  principle: Pick<Principle, 'id' | 'text'>,
  link: boolean,
) {
  return vaultTransaction([...keys, K.principles], (values) => {
    const state = read(values);
    const item = independentProgress(state).find((p) => p.id === expected.id);
    if (!item) throw new Error('推进已删除，请重新选择。');
    const ids = new Set(item.principleIds ?? []);
    if (ids.has(principle.id) === link) return item;
    if (item.updatedAt !== expected.updatedAt) throw new Error('推进已变更，请重新选择。');
    if (link) {
      if (item.endedAt !== undefined) throw new Error('推进已结束。');
      const sources = currentPrinciples(
        storedArray<Principle>(values[K.principles], K.principles) ?? [],
      );
      if (!sources.some((p) => p.id === principle.id && p.text === principle.text))
        throw new Error('原则已变更，请重新打开。');
      ids.add(principle.id);
    } else ids.delete(principle.id);
    item.principleIds = Array.from(ids);
    item.updatedAt = Math.max(Date.now(), item.updatedAt + 1);
    state.revision++;
    values[K.future] = stateFrom(state);
    return item;
  });
}

export const updateProgress = (item: Progress, change: ProgressChange) =>
  command((state) => changeProgress(state, item, change));
export const setProgressDirections = (item: Progress, ids: string[], title?: string) =>
  command((state) => {
    const linked = [...ids];
    if (title?.trim())
      linked.push(
        commands.putDirection(
          state,
          { id: generateSecureId('direction'), title, aiVisibility: 'private' },
          Date.now(),
        ).id,
      );
    return changeProgress(state, item, { kind: 'links', ids: linked });
  });
export const setDirectionProgress = (id: string, ids: string[], revision: number, title?: string) =>
  command((state) => {
    if (state.revision !== revision || !state.directions.some((d) => d.id === id))
      throw new Error('内容已变更，请重新打开');
    linkDirection(state, id, ids);
    if (title?.trim()) addProgress(state, title, [id]);
  });
export const deleteProgress = (item: Progress) =>
  vaultTransaction([...keys, FUTURE_DRAFT_KEY], (values) => {
    const state = read(values);
    const items = independentProgress(state);
    const current = items.find((p) => p.id === item.id);
    if (!current || current.updatedAt !== item.updatedAt) throw new Error('推进已变更，请重新打开');
    state.progress = items.filter((p) => p.id !== item.id);
    removeProgressDrafts(values, current);
    state.revision++;
    values[K.future] = stateFrom(state);
  });
const eventInput = () => ({ id: generateSecureId('future-event'), createdAt: Date.now() });
export const setDirectionStatus = (id: string, status: DirectionStatus) =>
  command((state) => commands.setDirectionStatus(state, id, status, eventInput()));
export const completeCurrentStep = (
  id: string,
  next?: string,
  expected?: Direction['currentStep'],
) =>
  command((state) => {
    checkStep(state, id, expected);
    return commands.completeCurrentStep(state, id, next, eventInput());
  });

/** Only the last completed step without a successor can still be changed. */
export const followUpCompletion = (
  id: string,
  eventId: string,
  action: { kind: 'undo' } | { kind: 'step' | 'effect'; text: string },
) =>
  command((state) => {
    const direction = state.directions.find((d) => d.id === id);
    const event = state.events.filter((e) => e.directionId === id && e.completion).at(-1);
    if (
      !direction ||
      direction.status !== 'active' ||
      direction.currentStep ||
      !event?.completion ||
      event.id !== eventId
    )
      throw new Error('行动已更新，请重新确认');
    if (action.kind === 'step')
      return commands.adjustCurrentStep(state, id, action.text, eventInput());
    direction.updatedAt = Date.now();
    if (action.kind === 'effect') {
      if (!action.text.trim()) throw new Error('请填写效果');
      event.completion.effect = action.text.trim();
    } else {
      direction.currentStep = { text: event.content, updatedAt: event.completion.stepUpdatedAt };
      // Preserve an authored observation as a regular progress note on undo.
      if (event.completion.effect) {
        event.content = event.completion.effect;
        delete event.completion;
      } else state.events = state.events.filter((e) => e.id !== eventId);
    }
  });

function checkStep(state: DirectionState, id: string, expected?: Direction['currentStep']) {
  const actual = state.directions.find((d) => d.id === id)?.currentStep;
  if (
    expected !== undefined &&
    (actual?.updatedAt !== expected?.updatedAt || actual?.text !== expected?.text)
  )
    throw new Error('行动已更新，请重新确认');
}
export const adjustCurrentStep = (id: string, next: string, expected?: Direction['currentStep']) =>
  command((state) => {
    checkStep(state, id, expected);
    return commands.adjustCurrentStep(state, id, next, eventInput());
  });
export const recordDirectionNote = (
  id: string,
  content: string,
  expected?: Direction['currentStep'],
) =>
  command((state) => {
    checkStep(state, id, expected);
    return commands.recordDirectionEvent(state, id, 'record', content, eventInput());
  });

export const editDirectionNote = (
  direction: Direction,
  note: DirectionState['events'][number],
  content: string,
) =>
  command((state) => {
    checkStep(state, direction.id, direction.currentStep);
    const current = state.directions.find((d) => d.id === direction.id);
    const index = state.events.findIndex((e) => e.id === note.id && e.directionId === direction.id);
    const event = state.events[index];
    if (
      !current?.currentStep ||
      current.status !== 'active' ||
      !event ||
      !isAuthoredNote(event) ||
      event.content !== note.content ||
      state.events
        .slice(index + 1)
        .some((e) => e.directionId === direction.id && (e.completion || e.previousStep === null))
    )
      throw new Error('进度已更新，请重新确认');
    state.events[index] = makeDirectionEvent(current, classifyDirectionNote(content), content, {
      id: event.id,
      createdAt: event.createdAt,
    });
    current.updatedAt = Date.now();
  });
export const recordAdvance = (id: string, content: string) =>
  command((state) => commands.recordDirectionEvent(state, id, 'advance', content, eventInput()));
export const recordObstacle = (id: string, content: string) =>
  command((state) => commands.recordDirectionEvent(state, id, 'obstacle', content, eventInput()));
/** Source erasure and its derived Future events are committed together. */
export function detachFutureSources(
  values: Record<string, unknown>,
  ids: Set<string>,
  retain: boolean,
  removedPrinciples = new Set<string>(),
) {
  const state = read(values);
  if (removedPrinciples.size) {
    for (const item of state.progress ?? [])
      if (item.principleIds)
        item.principleIds = item.principleIds.filter((id) => !removedPrinciples.has(id));
    for (const d of state.directions)
      if (d.sourcePrincipleId && removedPrinciples.has(d.sourcePrincipleId))
        delete d.sourcePrincipleId;
  }
  state.events = state.events
    .filter((e) => retain || !e.sourceEntryId || !ids.has(e.sourceEntryId))
    .map((e) =>
      e.sourceEntryId && ids.has(e.sourceEntryId) ? { ...e, sourceEntryId: undefined } : e,
    );
  for (const d of state.directions)
    if (d.sourceEntryIds?.some((id) => ids.has(id))) {
      d.sourceEntryIds = d.sourceEntryIds.filter((id) => !ids.has(id));
      d.aiVisibility = 'private';
    }
  // Raw historical copies must not resurrect deleted sources in a later restore.
  state.archiveOrigins = scrubFutureSources(state.archiveOrigins, ids);
  state.legacyArchives = state.legacyArchives?.map((archive) => ({
    ...archive,
    state: scrubFutureSources(archive.state, ids),
    actions: scrubFutureSources(archive.actions, ids),
  }));
  const actions = storedArray<ActionItem>(values[K.actions], K.actions) ?? [];
  values[K.actions] = actions.map((a) => ({
    ...a,
    sourceEntryId: a.sourceEntryId && ids.has(a.sourceEntryId) ? undefined : a.sourceEntryId,
    resultEntryId: a.resultEntryId && ids.has(a.resultEntryId) ? undefined : a.resultEntryId,
    evidenceEntryIds: a.evidenceEntryIds?.filter((id) => !ids.has(id)),
  }));
  state.revision++;
  values[K.future] = state;
}
/** Invoked only after the person confirms the Avatar proposal. */
export function saveArchiveDirection(input: {
  aiVisibility?: 'private' | 'allowed';
  proposalId: string;
  kind: 'vision' | 'goal' | 'action';
  text: string;
  tags: string[];
  sourceRefs: AvatarMemorySourceRef[];
}) {
  return command((state) => {
    if (!input.proposalId.trim() || !['vision', 'goal', 'action'].includes(input.kind))
      throw new Error('来源无效');
    const fingerprint = JSON.stringify([
      input.kind,
      input.text.trim(),
      input.tags,
      input.sourceRefs,
      input.aiVisibility ?? 'private',
    ]);
    const previous = Object.hasOwn(state.archiveOrigins ?? {}, input.proposalId)
      ? state.archiveOrigins![input.proposalId]
      : undefined;
    if (previous) {
      if (previous.fingerprint !== fingerprint) throw new Error('确认内容已改变，请重新发起保存');
      return previous;
    }
    const d = commands.putDirection(
      state,
      {
        id: generateSecureId('direction'),
        title: input.text,
        aiVisibility: input.aiVisibility ?? 'private',
      },
      Date.now(),
    );
    d.sourceEntryIds = input.sourceRefs
      .filter((ref) => ref.source === 'entry')
      .map((ref) => ref.id);
    const origin = { kind: input.kind, id: d.id, sourceRefs: input.sourceRefs, fingerprint };
    state.archiveOrigins = { ...state.archiveOrigins, [input.proposalId]: origin };
    return origin;
  });
}
