import { describe, expect, it } from 'vitest';
import type { Direction } from '../types/futureDirection';
import {
  adjustStep,
  changeDirectionStatus,
  classifyDirectionNote,
  completeStep,
  computeStagnationDays,
  inferBlockerType,
  makeDirectionEvent,
} from './futureDirectionDomain';

describe('future direction domain', () => {
  it.each([
    ['今天读了两页', 'advance'],
    ['今天加班没时间', 'obstacle'],
    ['遇到了困难', 'obstacle'],
    ['感觉焦虑', 'obstacle'],
    ['不再焦虑了', 'advance'],
    ['卡住了，打算换个方法', 'pivot'],
    ['改成每天读两页', 'pivot'],
    ['不打算调整计划', 'advance'],
    ['I feel anxious', 'obstacle'],
    ['No longer stuck', 'advance'],
    ['Switch to shorter sessions', 'pivot'],
  ])('infers the category of a free-form update: %s', (text, expected) => {
    expect(classifyDirectionNote(text)).toBe(expected);
  });

  it.each([
    ['最近很疲惫', 'energy'],
    ['I feel anxious', 'emotion'],
    ['不知道怎么开始', 'method'],
    ['waiting for resources', 'external'],
    ['其他原因', null],
  ])('classifies %s locally', (text, expected) => {
    expect(inferBlockerType(text)).toBe(expected);
  });

  it('counts complete days since the current step and clamps future timestamps', () => {
    const direction: Direction = {
      id: '1',
      title: '方向',
      status: 'active',
      aiVisibility: 'private',
      currentStep: { text: '下一步', updatedAt: 1000 },
      createdAt: 1000,
      updatedAt: 1000,
    };
    expect(computeStagnationDays(direction, 1000 + 6.5 * 86_400_000)).toBe(6);
    expect(computeStagnationDays(direction, 0)).toBe(0);
    expect(computeStagnationDays({ ...direction, currentStep: null }, 1000)).toBe(0);
  });
  it('records completed and adjusted steps without mutating the original', () => {
    const direction: Direction = {
      id: '1',
      title: '方向',
      status: 'active',
      aiVisibility: 'private',
      currentStep: { text: '原步骤', updatedAt: 1 },
      createdAt: 1,
      updatedAt: 1,
    };
    const completed = completeStep(direction, ' 新步骤 ', { id: 'a', createdAt: 2 });
    expect(completed.event).toMatchObject({ kind: 'advance', content: '原步骤', directionId: '1' });
    expect(completed.direction.currentStep).toEqual({ text: '新步骤', updatedAt: 2 });
    expect(direction.currentStep?.text).toBe('原步骤');
    const adjusted = adjustStep(completed.direction, '调整', { id: 'b', createdAt: 3 });
    expect(adjusted.event).toMatchObject({
      kind: 'pivot',
      previousStep: '新步骤',
      nextStep: '调整',
    });
    expect(
      completeStep(adjusted.direction, undefined, { id: 'c', createdAt: 4 }).direction.currentStep,
    ).toBeNull();
  });

  it('records status changes and classifies obstacles', () => {
    const direction: Direction = {
      id: '1',
      title: '方向',
      status: 'active',
      aiVisibility: 'allowed',
      currentStep: null,
      createdAt: 1,
      updatedAt: 1,
    };
    expect(
      changeDirectionStatus(direction, 'abandoned', { id: 'p', createdAt: 2 }).event,
    ).toMatchObject({ kind: 'pivot', previousStatus: 'active', nextStatus: 'abandoned' });
    expect(
      makeDirectionEvent(direction, 'obstacle', '很焦虑', { id: 'o', createdAt: 3 }),
    ).toMatchObject({ blockerType: 'emotion' });
    expect(() =>
      makeDirectionEvent(direction, 'advance', ' ', { id: 'x', createdAt: 3 }),
    ).toThrow();
  });
});
