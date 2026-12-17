import { describe, expect, it } from 'vitest';
import type { Direction, DirectionState } from '../types/futureDirection';
import { selectFutureAvatarContext } from './futureAvatarContext';

const direction = (id: string, overrides: Partial<Direction> = {}): Direction => ({
  id,
  title: id,
  status: 'active',
  currentStep: { text: '下一步', updatedAt: 0 },
  aiVisibility: 'allowed',
  createdAt: 0,
  updatedAt: 0,
  ...overrides,
});

describe('Future Avatar context', () => {
  it('excludes private directions and their events, and preserves temporal meanings', () => {
    const state: DirectionState = {
      schemaVersion: 2,
      revision: 0,
      directions: [direction('public'), direction('secret', { aiVisibility: 'private' })],
      events: [
        { id: 'a', directionId: 'public', kind: 'advance', content: '已推进', createdAt: 1 },
        {
          id: 'b',
          directionId: 'public',
          kind: 'obstacle',
          content: '很疲惫',
          blockerType: 'energy',
          createdAt: 2,
        },
        { id: 'c', directionId: 'secret', kind: 'advance', content: '秘密', createdAt: 3 },
      ],
    };
    const result = selectFutureAvatarContext(state, {
      now: 172_800_000,
      recentSince: 0,
      includeHistory: false,
    });
    expect(result.map((item) => item.temporalKind)).toEqual([
      'time_limited',
      'historical_fact',
      'current_understanding',
    ]);
    expect(result[0].stagnationDays).toBe(2);
    expect(result[2].blockerType).toBe('energy');
    expect(JSON.stringify(result)).not.toContain('秘密');
    expect(JSON.stringify(result)).not.toContain('secret');
  });
  it('excludes archived directions unless history is requested and distinguishes statuses', () => {
    const state: DirectionState = {
      schemaVersion: 2,
      revision: 0,
      directions: [
        direction('paused', { status: 'paused' }),
        direction('abandoned', { status: 'abandoned' }),
      ],
      events: [],
    };
    const options = { now: 1, recentSince: 0, includeHistory: false };
    expect(selectFutureAvatarContext(state, options)).toEqual([]);
    expect(
      selectFutureAvatarContext(state, { ...options, includeHistory: true }).map(
        (item) => item.status,
      ),
    ).toEqual(['paused', 'abandoned']);
  });
});
