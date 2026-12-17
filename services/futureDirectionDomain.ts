import type { BlockerType, Direction, FutureEvent } from '../types/futureDirection';

/** A note can describe a change without issuing a command to replace the step. */
export function classifyDirectionNote(content: string): FutureEvent['kind'] {
  const change =
    /改[为成到]|换成|换个|调整(?:为|成|到|计划|一下)|重新调整|重新安排|推迟到|提前到|缩短到|减少到/;
  const changeEn =
    /\b(?:switch(?:ed|ing)? to|chang(?:e|ed|ing) to|reschedul\w*|instead of|cut back to)\b/;
  const difficulty =
    /问题又出现|读取失败|卡住|卡在|卡点|遇到了?(?:问题|困难|阻碍)|有点难|太难|做不到|不知道(?:怎么|如何)|不会做/;
  const constraint =
    /没有?(?:时间|空|精力|动力|法|能|完成)|来不及|跟不上|太忙|被打断|资源不足|还在等/;
  const feeling = /太累|累了|疲惫|疲倦|焦虑|担心|害怕|沮丧/;
  const difficultyEn =
    /\b(?:stuck|blocked|struggling|too (?:busy|tired|hard)|no time|unable to|can't|couldn't|anxious|exhausted|waiting for)\b/;
  // Prefer the most recent intent, e.g. “没时间，改成每天读两页”.
  for (const clause of content
    .toLowerCase()
    .split(/[，。！？,;；!?\n]/)
    .reverse()) {
    if (change.test(clause) || changeEn.test(clause)) {
      if (!/不(?:想|用再?|打算|再)?(?:改|换|调整)|\b(?:not|don't) (?:switch|change)/.test(clause))
        return 'pivot';
    }
    if (/不再|没有?卡|解决了|克服了|no longer|not (?:stuck|blocked|anxious)/.test(clause)) continue;
    if ([difficulty, constraint, feeling, difficultyEn].some((pattern) => pattern.test(clause)))
      return 'obstacle';
  }
  return 'advance';
}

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
      completion: { stepUpdatedAt: direction.currentStep.updatedAt },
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
  kind: FutureEvent['kind'],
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

export function isAuthoredNote(event: FutureEvent) {
  return (
    !event.id.startsWith('feedback:') &&
    !event.completion &&
    !event.legacyEvidence &&
    !event.sourceActionId &&
    !event.sourceEntryId &&
    event.nextStatus === undefined &&
    event.previousStatus === undefined &&
    event.nextStep === undefined &&
    event.previousStep === undefined
  );
}
