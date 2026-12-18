import type {
  Direction,
  DirectionState,
  FutureEvent,
  Progress,
  ProgressNote,
} from '../types/futureDirection';
import { classifyDirectionNote, inferBlockerType } from './futureDirectionDomain';
import { generateSecureId } from './idGenerator';

type Titles = NonNullable<Progress['legacyTitles']>;
type FinishedAction = { done: FutureEvent; notes: FutureEvent[]; titles?: Titles };

// Transactions append in order, including when several events share a timestamp.
// A title change belongs to the same action. Only explicit completion starts a new group.
function groupActions(events: FutureEvent[], directions: Direction[]) {
  const earlier = new Map<string, FutureEvent[]>();
  const archiveNotes = (id: string, notes: FutureEvent[]) => {
    if (!notes.length) return;
    const group = earlier.get(id) ?? [];
    for (const note of notes) group.push(note);
    earlier.set(id, group);
  };
  const titles = new Map<string, Titles>();
  const current = new Map<string, FutureEvent[]>();
  const history: FinishedAction[] = [];

  for (const event of events) {
    const id = event.directionId;
    const notes = current.get(id) ?? [];
    if (event.nextStep && event.previousStep !== undefined && !event.legacyEvidence) {
      const changes = titles.get(id) ?? [];
      const { id: eventId, createdAt, previousStep, nextStep } = event;
      changes.push({ id: eventId, createdAt, previousStep, nextStep });
      titles.set(id, changes);
    }
    if (event.completion) {
      history.push({ done: event, notes: notes.reverse(), titles: titles.get(id) });
      titles.delete(id);
      current.delete(id);
    } else if (
      event.legacyEvidence ||
      event.sourceEntryId ||
      event.sourceActionId ||
      event.id.startsWith('feedback:')
    ) {
      archiveNotes(id, [event]);
    } else if (event.nextStep && event.previousStep === null) {
      // Before the first step, updates belonged to the direction alone.
      archiveNotes(id, notes);
      current.delete(id);
    } else if (event.nextStatus === undefined && event.nextStep === undefined) {
      notes.push(event);
      current.set(id, notes);
    }
  }
  for (const d of directions) {
    if (!d.currentStep) {
      archiveNotes(d.id, current.get(d.id) ?? []);
      current.delete(d.id);
    }
  }
  for (const notes of earlier.values()) notes.sort((a, b) => b.createdAt - a.createdAt);
  for (const notes of current.values()) notes.reverse();
  return { current, earlier, titles, history: history.reverse() };
}

// Present legacy steps without rewriting the vault on read. The same projection is
// committed atomically with the first progress write or unlinking a direction.
export function progressView(state: DirectionState) {
  const { current, earlier, titles, history } = groupActions(state.events, state.directions);
  const items = [...(state.progress ?? [])];
  function migrate(
    id: string,
    directionId: string,
    title: string,
    createdAt: number,
    events: FutureEvent[],
    legacyTitles?: Titles,
    done?: FutureEvent,
  ) {
    const notes: ProgressNote[] = events.map(({ id, kind, createdAt, content, blockerType }) => ({
      id,
      kind,
      createdAt,
      content,
      blockerType,
    }));
    if (done?.completion?.effect)
      notes.unshift({
        id: done.id,
        kind: 'advance',
        createdAt: done.createdAt,
        content: done.completion.effect,
      });
    items.push({
      id,
      title,
      directionIds: [directionId],
      createdAt,
      updatedAt: done?.createdAt ?? notes[0]?.createdAt ?? createdAt,
      endedAt: done?.createdAt,
      aiVisibility: 'private',
      ...(legacyTitles?.length ? { legacyTitles } : {}),
      notes,
    });
  }
  for (const { done, notes, titles: changes } of history)
    migrate(
      'finished:' + done.id,
      done.directionId,
      done.content,
      done.completion!.stepUpdatedAt,
      notes,
      changes,
      done,
    );
  for (const d of state.directions)
    if (d.currentStep)
      migrate(
        'step:' + d.id + ':' + d.currentStep.updatedAt,
        d.id,
        d.currentStep.text,
        d.currentStep.updatedAt,
        current.get(d.id) ?? [],
        titles.get(d.id),
      );
  return { items, earlier };
}

export const lastActivity = (item: Progress) => item.notes[0]?.createdAt ?? item.createdAt;

export function independentProgress(state: DirectionState) {
  const { items, earlier } = progressView(state);
  if (items.length !== (state.progress?.length ?? 0)) {
    const retained = new Set([...earlier.values()].flat().map((e) => e.id));
    state.events = state.events.filter((e) => retained.has(e.id) || e.nextStatus !== undefined);
    for (const d of state.directions) d.currentStep = null;
  }
  state.progress = items;
  return items;
}

function note(
  content: string,
  createdAt: number,
  id = generateSecureId('progress-note'),
  options?: { kind?: 'advance' | 'obstacle'; effective?: boolean },
): ProgressNote {
  const text = content.trim();
  if (!text) throw new Error('请填写进展');
  const kind = options?.kind ?? classifyDirectionNote(text);
  const effective = kind === 'advance' && options?.effective ? true : undefined;
  return {
    id,
    content: text,
    createdAt,
    kind,
    ...(kind === 'obstacle' ? { blockerType: inferBlockerType(text) } : {}),
    ...(effective ? { effective } : {}),
  };
}

export function addProgress(
  state: DirectionState,
  title: string,
  directionIds: string[],
  first?: string,
) {
  const now = Date.now();
  if (!title.trim()) throw new Error('请填写推进名称');
  const item: Progress = {
    id: generateSecureId('progress'),
    title: title.trim(),
    aiVisibility: 'private',
    directionIds,
    createdAt: now,
    updatedAt: now,
    notes: first?.trim() ? [note(first, now)] : [],
  };
  independentProgress(state).unshift(item);
  return item;
}

export type ProgressChange =
  | { kind: 'rename'; text: string }
  | { kind: 'append'; text: string; noteKind?: 'advance' | 'obstacle'; effective?: boolean }
  | {
      kind: 'edit';
      id: string;
      text: string;
      noteKind?: 'advance' | 'obstacle';
      effective?: boolean;
    }
  | { kind: 'visibility' | 'end' | 'restore' }
  | { kind: 'links'; ids: string[] };

export function changeProgress(state: DirectionState, expected: Progress, change: ProgressChange) {
  const item = independentProgress(state).find((p) => p.id === expected.id);
  if (!item || item.updatedAt !== expected.updatedAt) throw new Error('推进已变更，请重新打开');
  const now = Math.max(Date.now(), item.updatedAt + 1);
  switch (change.kind) {
    case 'rename':
      if (!change.text.trim()) throw new Error('请填写推进名称');
      item.title = change.text.trim();
      break;
    case 'append':
      if (item.endedAt !== undefined) throw new Error('推进已结束');
      item.notes.unshift(
        note(change.text, now, undefined, {
          kind: change.noteKind,
          effective: change.effective,
        }),
      );
      break;
    case 'edit': {
      if (item.endedAt !== undefined) throw new Error('推进已结束');
      const index = item.notes.findIndex((n) => n.id === change.id);
      if (index < 0) throw new Error('进展已变更，请重新打开');
      const prev = item.notes[index];
      item.notes[index] = note(change.text, prev.createdAt, change.id, {
        kind: change.noteKind,
        effective: change.effective ?? (change.noteKind ? false : prev.effective),
      });
      break;
    }
    case 'visibility':
      item.aiVisibility = item.aiVisibility === 'private' ? 'allowed' : 'private';
      item.aiConsentAt = now;
      break;
    case 'end':
      item.endedAt = now;
      break;
    case 'restore':
      delete item.endedAt;
      break;
    case 'links':
      item.directionIds = change.ids;
      break;
  }
  item.updatedAt = now;
  return item;
}

// Change only this edge of each relationship. Other choices stay intact.
export function linkDirection(state: DirectionState, id: string, ids: string[]) {
  const wanted = new Set(ids);
  for (const p of independentProgress(state)) {
    const selected = wanted.delete(p.id);
    if (selected === p.directionIds.includes(id)) continue;
    p.directionIds = selected ? [...p.directionIds, id] : p.directionIds.filter((d) => d !== id);
    p.updatedAt = Math.max(Date.now(), p.updatedAt + 1);
  }
  if (wanted.size) throw new Error('推进已变更，请重新打开');
}
