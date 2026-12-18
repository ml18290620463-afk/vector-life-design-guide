import { describe, expect, it } from 'vitest';
import type { DirectionState } from '../types/futureDirection';
import {
  adjustCurrentStep,
  completeCurrentStep,
  putDirection,
  recordDirectionEvent,
  removeDirection,
  setDirectionStatus,
} from './futureDirectionCommands';

describe('direction commands', () => {
  it('keeps the consent time on text edits and changes it on a visibility decision', () => {
    const state: DirectionState = { schemaVersion: 2, revision: 0, directions: [], events: [] };
    const initial = putDirection(state, { id: 'd', title: '运动', aiVisibility: 'private' }, 1);
    const renamed = putDirection(state, { ...initial, title: '日常运动' }, 2);
    expect(renamed).toMatchObject({ updatedAt: 2, aiConsentAt: 1, aiVisibility: 'private' });
    const allowed = putDirection(state, { ...renamed, aiVisibility: 'allowed' }, 3);
    expect(allowed.aiConsentAt).toBe(3);
    const edited = putDirection(state, { ...allowed, why: '恢复体力' }, 4);
    expect(edited).toMatchObject({ updatedAt: 4, aiConsentAt: 3, aiVisibility: 'allowed' });
    const privateAgain = putDirection(state, { ...edited, aiVisibility: 'private' }, 5);
    expect(privateAgain.aiConsentAt).toBe(5);
  });

  it('preserves steps, records events and removes dependent events with a direction', () => {
    const state: DirectionState = { schemaVersion: 2, revision: 0, directions: [], events: [] };
    putDirection(state, { id: 'd', title: ' 方向 ', aiVisibility: 'private' }, 1);
    adjustCurrentStep(state, 'd', '第一步', { id: 'a', createdAt: 2 });
    completeCurrentStep(state, 'd', '第二步', { id: 'b', createdAt: 3 });
    recordDirectionEvent(state, 'd', 'obstacle', '感觉焦虑', { id: 'c', createdAt: 4 });
    setDirectionStatus(state, 'd', 'paused', { id: 'e', createdAt: 5 });
    expect(state.directions[0]).toMatchObject({
      title: '方向',
      status: 'paused',
      currentStep: { text: '第二步', updatedAt: 3 },
      aiVisibility: 'private',
    });
    expect(state.events).toMatchObject([
      { kind: 'pivot', previousStep: null, nextStep: '第一步' },
      { kind: 'advance', content: '第一步' },
      { kind: 'obstacle', blockerType: 'emotion' },
      { kind: 'pivot', previousStatus: 'active', nextStatus: 'paused' },
    ]);
    removeDirection(state, 'd');
    expect(state.directions).toEqual([]);
    expect(state.events).toEqual([]);
  });
  it('rejects invalid commands before changing state', () => {
    const state: DirectionState = { schemaVersion: 2, revision: 0, directions: [], events: [] };
    expect(() =>
      putDirection(state, { id: 'd', title: ' ', aiVisibility: 'private' }, 1),
    ).toThrow();
    expect(() => adjustCurrentStep(state, 'missing', 'step', { id: 'e', createdAt: 1 })).toThrow();
    expect(state.directions).toEqual([]);
    expect(state.events).toEqual([]);
  });
  it('rejects duplicate event identifiers without changing the direction', () => {
    const state: DirectionState = { schemaVersion: 2, revision: 0, directions: [], events: [] };
    putDirection(state, { id: 'd', title: '方向', aiVisibility: 'private' }, 1);
    adjustCurrentStep(state, 'd', '第一步', { id: 'event', createdAt: 2 });
    const before = structuredClone(state);
    expect(() => adjustCurrentStep(state, 'd', '第二步', { id: 'event', createdAt: 3 })).toThrow();
    expect(state).toEqual(before);
  });
});
