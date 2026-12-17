import type { DirectionState } from '../types/futureDirection';
import { computeStagnationDays } from './futureDirectionDomain';

export type FutureAvatarContext = {
  id: string;
  directionId: string;
  directionTitle: string;
  status: 'active' | 'paused' | 'completed' | 'abandoned';
  temporalKind: 'time_limited' | 'historical_fact' | 'current_understanding';
  content: string;
  stagnationDays?: number;
  blockerType?: string | null;
};

/** Select only explicitly permitted records. Callers decide whether the question asks for history. */
export function selectFutureAvatarContext(
  state: DirectionState,
  options: { now: number; includeHistory: boolean; recentSince: number },
): FutureAvatarContext[] {
  const result: FutureAvatarContext[] = [];
  for (const direction of state.directions) {
    if (direction.aiVisibility !== 'allowed') continue;
    if (direction.status !== 'active' && !options.includeHistory) continue;
    const base = {
      id: direction.id,
      directionId: direction.id,
      directionTitle: direction.title,
      status: direction.status,
    };
    if (direction.status === 'active') {
      result.push({
        ...base,
        temporalKind: 'time_limited',
        content: [direction.title, direction.why, direction.currentStep?.text]
          .filter(Boolean)
          .join('；'),
        stagnationDays: computeStagnationDays(direction, options.now),
      });
    }
    if (direction.status !== 'active' && options.includeHistory) {
      result.push({ ...base, temporalKind: 'historical_fact', content: direction.status });
    }
    for (const event of state.events) {
      if (event.directionId !== direction.id) continue;
      if (event.kind === 'advance') {
        result.push({
          ...base,
          id: event.id,
          temporalKind: 'historical_fact',
          content: event.completion?.effect
            ? `${event.content}；效果：${event.completion.effect}`
            : event.content,
        });
      } else if (event.kind === 'obstacle' && event.createdAt >= options.recentSince) {
        result.push({
          ...base,
          id: event.id,
          temporalKind: 'current_understanding',
          content: event.content,
          blockerType: event.blockerType,
        });
      }
    }
  }
  // Associations do not grant consent in either direction.
  for (const p of state.progress ?? []) {
    const ended = p.endedAt !== undefined;
    if (p.aiVisibility !== 'allowed' || (ended && !options.includeHistory)) continue;
    const base = {
      directionId: p.id,
      directionTitle: p.title,
      status: ended ? ('completed' as const) : ('active' as const),
    };
    result.push({
      ...base,
      id: p.id,
      temporalKind: ended ? 'historical_fact' : 'time_limited',
      content: ended ? '已结束' : '正在推进',
    });
    for (const n of p.notes) {
      if (n.kind === 'obstacle' && n.createdAt < options.recentSince) continue;
      result.push({
        ...base,
        id: n.id,
        temporalKind: n.kind === 'obstacle' ? 'current_understanding' : 'historical_fact',
        content: n.effective ? `有效经验：${n.content}` : n.content,
        blockerType: n.blockerType,
      });
    }
  }
  return result;
}
