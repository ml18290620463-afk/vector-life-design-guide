import { describe, expect, it } from 'vitest';
import { directionStateFrom, emptyDirectionState } from './futureDirectionState';

describe('direction state validation', () => {
  it('accepts missing data and returns an isolated valid state', () => {
    expect(directionStateFrom(undefined)).toEqual(emptyDirectionState());
    const state = emptyDirectionState();
    expect(directionStateFrom(state)).not.toBe(state);
  });
  it('rejects corrupt data, duplicate IDs and orphan events', () => {
    expect(() =>
      directionStateFrom({ schemaVersion: 2, revision: -1, directions: [], events: [] }),
    ).toThrow();
    const direction = {
      id: 'd',
      title: '方向',
      status: 'active',
      currentStep: null,
      aiVisibility: 'private',
      createdAt: 1,
      updatedAt: 1,
    };
    expect(() =>
      directionStateFrom({
        schemaVersion: 2,
        revision: 0,
        directions: [direction, direction],
        events: [],
      }),
    ).toThrow();
    expect(() =>
      directionStateFrom({
        schemaVersion: 2,
        revision: 0,
        directions: [direction],
        events: [{ id: 'e', directionId: 'missing', createdAt: 2, kind: 'advance', content: 'x' }],
      }),
    ).toThrow();
    expect(() =>
      directionStateFrom({
        schemaVersion: 2,
        revision: 0,
        directions: [direction],
        events: [
          {
            id: 'e',
            directionId: 'd',
            createdAt: 2,
            kind: 'advance',
            content: 'x',
            blockerType: 'energy',
          },
        ],
      }),
    ).toThrow();
  });
});

it('rejects malformed optional migration containers', () => {
  for (const extra of [
    { legacyArchives: {} },
    { legacyArchives: [null] },
    { archiveOrigins: [] },
    { archiveOrigins: { p: { id: 'missing', kind: 'goal', sourceRefs: [] } } },
  ])
    expect(() => directionStateFrom({ ...emptyDirectionState(), ...extra })).toThrow();
});
