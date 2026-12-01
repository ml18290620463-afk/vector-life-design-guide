import type { BlockerType, Direction } from '../types/futureDirection';

/** Local, deterministic hints; an unrecognized obstacle stays unclassified. */
export function inferBlockerType(content: string): BlockerType | null {
  const text = content.toLowerCase();
  if (/疲惫|疲倦|累了|没精力|睡眠|exhaust|tired|fatigue|energy/.test(text)) return 'energy';
  if (/焦虑|害怕|恐惧|情绪|沮丧|担心|anxious|anxiety|fear|afraid/.test(text)) return 'emotion';
  if (/方法|不会|不知道怎么|缺乏技能|method|how to|skill/.test(text)) return 'method';
  if (/外部|环境|等待|资源不足|external|waiting|resources/.test(text)) return 'external';
  return null;
}

export function computeStagnationDays(direction: Direction, now: number): number {
  if (!direction.currentStep) return 0;
  return Math.max(0, Math.floor((now - direction.currentStep.updatedAt) / 86_400_000));
}

type EventInput = Pick<import('../types/futureDirection').FutureEvent, 'id' | 'createdAt'>;
type Change = { direction: Direction; event: import('../types/futureDirection').FutureEvent };

function requiredText(value: string): string {
  const text = value.trim();
  if (!text) throw new Error('请填写内容');
  return text;
}

export function completeStep(
  direction: Direction,
  next: string | undefined,
  input: EventInput,
): Change {
  if (direction.status !== 'active') throw new Error('请先恢复方向再记录推进');
  if (!direction.currentStep) throw new Error('当前没有下一步');
  const text = next?.trim() || null;
  return {
    direction: {
      ...direction,
      currentStep: text ? { text, updatedAt: input.createdAt } : null,
      updatedAt: input.createdAt,
    },
    event: {
      ...input,
      directionId: direction.id,
      kind: 'advance',
      content: direction.currentStep.text,
    },
  };
}

export function adjustStep(direction: Direction, next: string, input: EventInput): Change {
  if (direction.status !== 'active') throw new Error('请先恢复方向再调整步骤');
  const text = requiredText(next);
  return {
    direction: {
      ...direction,
      currentStep: { text, updatedAt: input.createdAt },
      updatedAt: input.createdAt,
    },
    event: {
      ...input,
      directionId: direction.id,
      kind: 'pivot',
      content: text,
      previousStep: direction.currentStep?.text ?? null,
      nextStep: text,
    },
  };
}

export function changeDirectionStatus(
  direction: Direction,
  status: Direction['status'],
  input: EventInput,
): Change {
  if (!['active', 'paused', 'completed', 'abandoned'].includes(status))
    throw new Error('方向状态无效');
  if (direction.status === status) throw new Error('方向状态未改变');
  return {
    direction: { ...direction, status, updatedAt: input.createdAt },
    event: {
      ...input,
      directionId: direction.id,
      kind: 'pivot',
      content: status,
      previousStatus: direction.status,
      nextStatus: status,
    },
  };
}

export function makeDirectionEvent(
  direction: Direction,
  kind: 'advance' | 'obstacle',
  content: string,
  input: EventInput,
): import('../types/futureDirection').FutureEvent {
  if (direction.status !== 'active') throw new Error('请先恢复方向再记录动态');
  const text = requiredText(content);
  return {
    ...input,
    directionId: direction.id,
    kind,
    content: text,
    ...(kind === 'obstacle' ? { blockerType: inferBlockerType(text) } : {}),
  };
}
