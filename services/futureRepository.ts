import type { AvatarMemorySourceRef } from '../features/avatar/types';
import type { ActionItem, Principle } from '../types';
import { currentPrinciples, currentPrincipleIds } from './principleRevision';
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
function requireCurrent(values: Record<string, unknown>, source: { id: string; text?: string }) {
  const candidates = currentPrinciples(
    storedArray<Principle>(values[K.principles], K.principles) ?? [],
  );
  if (
    !candidates.some(
      (p) => p.id === source.id && (source.text === undefined || p.text === source.text),
    )
  )
    throw new Error('原则已变更，请重新打开。');
}

// Losing a dependency must never make its previously private contents readable.
function isolateDetached(item: Direction | Progress | ActionItem) {
  if (item.aiVisibility !== 'allowed') return;
  item.aiVisibility = 'private';
  item.aiConsentAt = Math.max(Date.now(), (item.aiConsentAt ?? 0) + 1);
  item.updatedAt = Math.max((item.updatedAt ?? item.createdAt) + 1, item.aiConsentAt);
}

// Reconcile restored snapshots on read. Persist the same mapping when revising
// a principle, without reordering actions or changing when they were written.
function remapSources(state: DirectionState, resolve: (id: string) => string | undefined) {
  let changed = false;
  for (const p of state.progress ?? []) {
    const ids = p.principleIds;
    if (!ids) continue;
    const mapped = ids.map(resolve);
    if (mapped.includes(undefined)) isolateDetached(p);
    const next = [...new Set(mapped.filter((id): id is string => id !== undefined))];
    if (next.length !== ids.length || next.some((id, i) => id !== ids[i])) {
      p.principleIds = next;
      changed = true;
    }
  }
  for (const d of state.directions) {
    if (!d.sourcePrincipleId) continue;
    const next = resolve(d.sourcePrincipleId);
    if (next === d.sourcePrincipleId) continue;
    if (next) d.sourcePrincipleId = next;
    else {
      isolateDetached(d);
      delete d.sourcePrincipleId;
    }
    changed = true;
  }
  return changed;
}

function resolveFuturePrinciples(state: DirectionState, principles: Principle[]) {
  const latest = currentPrincipleIds(principles);
  remapSources(state, (id) => latest.get(id) ?? id);
  return state;
}

export function reviseFutureSources(
  values: Record<string, unknown>,
  ids: Set<string>,
  successor?: string,
) {
  if (withLegacyValue(values[K.future], K.future) === undefined) return;
  const state = read(values);
  if (!remapSources(state, (id) => (ids.has(id) ? successor : id))) return;
  state.revision++;
  values[K.future] = stateFrom(state);
}

export async function readFutureSnapshot() {
  return migrateFuture()
    .then(() =>
      vaultTransaction(
        [...keys, K.principles],
        (values) => ({
          state: resolveFuturePrinciples(
            read(values),
            storedArray<Principle>(values[K.principles], K.principles) ?? [],
          ),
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
function command<T>(fn: (state: DirectionState) => T, source?: { id: string; text?: string }) {
  return vaultTransaction(source ? [...keys, K.principles] : keys, (values) => {
    if (source) requireCurrent(values, source);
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
  command(
    (state) => {
      if (input.id) checkDirection(state, input.id, expectedUpdatedAt);
      const result = commands.putDirection(
        state,
        { ...input, id: input.id ?? generateSecureId('direction') },
        Date.now(),
      );
      if (input.sourcePrincipleId) result.sourcePrincipleId = input.sourcePrincipleId;
      if (input.sourceEntryIds) result.sourceEntryIds = [...input.sourceEntryIds];
      if (!input.id && input.progressIds?.length)
        linkDirection(state, result.id, input.progressIds);
      const next = input.nextStep?.trim();
      if (next && next !== result.currentStep?.text)
        commands.adjustCurrentStep(state, result.id, next, eventInput());
      return state.directions.find((d) => d.id === result.id)!;
    },
    input.sourcePrincipleId ? { id: input.sourcePrincipleId } : undefined,
  );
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
  principle?: Principle,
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
    const created = addProgress(state, title, directionIds, first);
    if (principle) created.principleIds = [principle.id];
    return created;
  }, principle);
// A direction has one source. Never replace an existing source implicitly.
export function setDirectionPrinciple(
  expected: Direction,
  principle: Pick<Principle, 'id' | 'text'>,
  link: boolean,
) {
  return vaultTransaction([...keys, K.principles], (values) => {
    requireCurrent(values, principle);
    const state = resolveFuturePrinciples(
      read(values),
      storedArray<Principle>(values[K.principles], K.principles) ?? [],
    );
    checkDirection(state, expected.id, expected.updatedAt);
    const item = state.directions.find((d) => d.id === expected.id)!;
    if (
      item.sourcePrincipleId !== expected.sourcePrincipleId ||
      (item.sourcePrincipleId && item.sourcePrincipleId !== principle.id)
    )
      throw new DirectionChangedError();
    if (link === (item.sourcePrincipleId === principle.id)) return item;
    if (link) item.sourcePrincipleId = principle.id;
    else {
      delete item.sourcePrincipleId;
      isolateDetached(item);
    }
    item.updatedAt = Math.max(Date.now(), item.updatedAt + 1);
    state.revision++;
    values[K.future] = stateFrom(state);
    return item;
  });
}

/** Link the current principle and an existing action atomically. Stale choices must not resurrect a deleted source. */
export function setProgressPrinciple(
  expected: Progress,
  principle: Pick<Principle, 'id' | 'text'>,
  link: boolean,
) {
  return vaultTransaction([...keys, K.principles], (values) => {
    requireCurrent(values, principle);
    const state = resolveFuturePrinciples(
      read(values),
      storedArray<Principle>(values[K.principles], K.principles) ?? [],
    );
    const item = independentProgress(state).find((p) => p.id === expected.id);
    if (!item) throw new Error('推进已删除，请重新选择。');
    const ids = new Set(item.principleIds ?? []);
    if (ids.has(principle.id) === link) return item;
    if (item.updatedAt !== expected.updatedAt) throw new Error('推进已变更，请重新选择。');
    if (link) {
      if (item.endedAt !== undefined) throw new Error('推进已结束。');
      ids.add(principle.id);
    } else {
      ids.delete(principle.id);
      isolateDetached(item);
    }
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
    if (state.archiveOrigins) {
      for (const [key, origin] of Object.entries(state.archiveOrigins))
        if (origin.id === item.id) delete state.archiveOrigins[key];
    }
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
  if (removedPrinciples.size)
    remapSources(state, (id) => (removedPrinciples.has(id) ? undefined : id));
  const affectedDirections = new Set(
    state.events
      .filter((e) => e.sourceEntryId && ids.has(e.sourceEntryId))
      .map((e) => e.directionId),
  );
  for (const origin of Object.values(state.archiveOrigins ?? {}))
    if (origin.sourceRefs.some((ref) => ref.source === 'entry' && ids.has(ref.id)))
      affectedDirections.add(origin.id);
  state.events = state.events
    .filter((e) => retain || !e.sourceEntryId || !ids.has(e.sourceEntryId))
    .map((e) =>
      e.sourceEntryId && ids.has(e.sourceEntryId) ? { ...e, sourceEntryId: undefined } : e,
    );
  for (const d of state.directions) {
    if (affectedDirections.has(d.id)) isolateDetached(d);
    if (d.sourceEntryIds?.some((id) => ids.has(id))) {
      d.sourceEntryIds = d.sourceEntryIds.filter((id) => !ids.has(id));
      isolateDetached(d);
    }
  }
  // Raw historical copies must not resurrect deleted sources in a later restore.
  for (const p of state.progress ?? []) {
    if (affectedDirections.has(p.id)) {
      p.aiVisibility = 'private';
      p.updatedAt = Math.max(Date.now(), p.updatedAt + 1);
    }
  }
  state.archiveOrigins = scrubFutureSources(state.archiveOrigins, ids);
  state.legacyArchives = state.legacyArchives?.map((archive) => ({
    ...archive,
    state: scrubFutureSources(archive.state, ids),
    actions: scrubFutureSources(archive.actions, ids),
  }));
  const actions = storedArray<ActionItem>(values[K.actions], K.actions) ?? [];
  values[K.actions] = actions.map((a) => {
    const next = { ...a };
    if (
      affectedDirections.has(a.id) ||
      (a.sourceEntryId && ids.has(a.sourceEntryId)) ||
      (a.resultEntryId && ids.has(a.resultEntryId)) ||
      a.evidenceEntryIds?.some((id) => ids.has(id))
    ) {
      isolateDetached(next);
      if (next.sourceEntryId && ids.has(next.sourceEntryId)) delete next.sourceEntryId;
      if (next.resultEntryId && ids.has(next.resultEntryId)) delete next.resultEntryId;
      if (next.evidenceEntryIds)
        next.evidenceEntryIds = next.evidenceEntryIds.filter((id) => !ids.has(id));
    }
    return next;
  });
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
    if (input.kind === 'action') {
      const progress = addProgress(state, input.text, []);
      if (input.aiVisibility === 'allowed') {
        progress.aiVisibility = 'allowed';
        progress.aiConsentAt = Date.now();
      }
      const origin = {
        kind: input.kind,
        id: progress.id,
        sourceRefs: input.sourceRefs,
        fingerprint,
      };
      state.archiveOrigins = { ...state.archiveOrigins, [input.proposalId]: origin };
      return origin;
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
