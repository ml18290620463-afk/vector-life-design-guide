import type { AvatarMemorySourceRef } from '../features/avatar/types';
import type { ActionItem } from '../types';
import type { Direction, DirectionState, DirectionStatus } from '../types/futureDirection';
import { emptyFutureState, localDate, stateFrom } from './futureDomain';
import * as commands from './futureDirectionCommands';
import { DiaryStorageKeys as K } from './diaryStorage';
import { generateSecureId } from './idGenerator';
import { vaultTransaction, VaultLockedError } from './vaultTransaction';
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
export const saveDirection = (
  input: Pick<Direction, 'title' | 'aiVisibility'> &
    Partial<Pick<Direction, 'id' | 'why' | 'sourceEntryIds'>> & { nextStep?: string },
  expectedUpdatedAt?: number,
) =>
  command((state) => {
    if (
      input.id &&
      !state.directions.some(
        (d) =>
          d.id === input.id &&
          (expectedUpdatedAt === undefined || d.updatedAt === expectedUpdatedAt),
      )
    )
      throw new Error('方向已更新，请重新打开');
    const result = commands.putDirection(
      state,
      { ...input, id: input.id ?? generateSecureId('direction') },
      Date.now(),
    );
    if (input.sourceEntryIds) result.sourceEntryIds = [...input.sourceEntryIds];
    const next = input.nextStep?.trim();
    if (next && next !== result.currentStep?.text)
      commands.adjustCurrentStep(state, result.id, next, eventInput());
    return state.directions.find((d) => d.id === result.id)!;
  });
export const deleteDirection = (id: string) =>
  command((state) => commands.removeDirection(state, id));
const eventInput = () => ({ id: generateSecureId('future-event'), createdAt: Date.now() });
export const setDirectionStatus = (id: string, status: DirectionStatus) =>
  command((state) => commands.setDirectionStatus(state, id, status, eventInput()));
export const completeCurrentStep = (id: string, next?: string) =>
  command((state) => commands.completeCurrentStep(state, id, next, eventInput()));
export const adjustCurrentStep = (id: string, next: string) =>
  command((state) => commands.adjustCurrentStep(state, id, next, eventInput()));
export const recordAdvance = (id: string, content: string) =>
  command((state) => commands.recordDirectionEvent(state, id, 'advance', content, eventInput()));
export const recordObstacle = (id: string, content: string) =>
  command((state) => commands.recordDirectionEvent(state, id, 'obstacle', content, eventInput()));
/** Source erasure and its derived Future events are committed together. */
export function detachFutureSources(
  values: Record<string, unknown>,
  ids: Set<string>,
  retain: boolean,
) {
  const state = read(values);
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
