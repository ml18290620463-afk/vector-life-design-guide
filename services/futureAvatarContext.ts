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
          content: event.content,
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
  return result;
}
