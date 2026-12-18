import type {
  Direction,
  DirectionState,
  DirectionStatus,
  FutureEvent,
} from '../types/futureDirection';
import {
  adjustStep,
  changeDirectionStatus,
  classifyDirectionNote,
  completeStep,
  makeDirectionEvent,
} from './futureDirectionDomain';

/** These functions mutate a transaction-local state; the caller persists it atomically. */
export function putDirection(
  state: DirectionState,
  input: Pick<Direction, 'id' | 'title' | 'aiVisibility'> & Partial<Pick<Direction, 'why'>>,
  now: number,
): Direction {
  if (!input.id.trim()) throw new Error('方向标识无效');
  if (!['allowed', 'private'].includes(input.aiVisibility)) throw new Error('隐私设置无效');
  if (!Number.isFinite(now) || now < 0) throw new Error('时间无效');
  const title = input.title.trim();
  if (!title) throw new Error('请填写方向');
  const previous = state.directions.find((direction) => direction.id === input.id);
  const next: Direction = {
    ...previous,
    id: input.id,
    title,
    why: input.why?.trim() || undefined,
    aiVisibility: input.aiVisibility,
    aiConsentAt:
      previous?.aiVisibility === input.aiVisibility
        ? previous.aiConsentAt
        : Math.max(now, (previous?.aiConsentAt ?? 0) + 1),
    status: previous?.status ?? 'active',
    currentStep: previous?.currentStep ?? null,
    createdAt: previous?.createdAt ?? now,
    updatedAt: previous ? Math.max(now, previous.updatedAt + 1) : now,
  };
  state.directions = [...state.directions.filter((direction) => direction.id !== input.id), next];
  return next;
}

export function removeDirection(state: DirectionState, id: string): void {
  requireDirection(state, id);
  state.directions = state.directions.filter((direction) => direction.id !== id);
  state.events = state.events.filter((event) => event.directionId !== id);
  if (state.archiveOrigins)
    state.archiveOrigins = Object.fromEntries(
      Object.entries(state.archiveOrigins).filter(([, origin]) => origin.id !== id),
    );
}

function requireDirection(state: DirectionState, id: string): Direction {
  const direction = state.directions.find((item) => item.id === id);
  if (!direction) throw new Error('方向不存在');
  return direction;
}

type Input = { id: string; createdAt: number };
type Transition = { direction: Direction; event: FutureEvent };
function apply(state: DirectionState, transition: Transition): FutureEvent {
  if (!transition.event.id.trim() || state.events.some((event) => event.id === transition.event.id))
    throw new Error('事件标识无效或已存在');
  if (!Number.isFinite(transition.event.createdAt) || transition.event.createdAt < 0)
    throw new Error('时间无效');
  state.directions = state.directions.map((direction) =>
    direction.id === transition.direction.id ? transition.direction : direction,
  );
  state.events.push(transition.event);
  return transition.event;
}

export function setDirectionStatus(
  state: DirectionState,
  id: string,
  status: DirectionStatus,
  input: Input,
): FutureEvent {
  return apply(state, changeDirectionStatus(requireDirection(state, id), status, input));
}

export function completeCurrentStep(
  state: DirectionState,
  id: string,
  next: string | undefined,
  input: Input,
): FutureEvent {
  return apply(state, completeStep(requireDirection(state, id), next, input));
}

export function adjustCurrentStep(
  state: DirectionState,
  id: string,
  next: string,
  input: Input,
): FutureEvent {
  return apply(state, adjustStep(requireDirection(state, id), next, input));
}

export function recordDirectionEvent(
  state: DirectionState,
  id: string,
  kind: 'advance' | 'obstacle' | 'record',
  content: string,
  input: Input,
): FutureEvent {
  const direction = requireDirection(state, id);
  const event = makeDirectionEvent(
    direction,
    kind === 'record' ? classifyDirectionNote(content) : kind,
    content,
    input,
  );
  return apply(state, { direction: { ...direction, updatedAt: input.createdAt }, event });
}
