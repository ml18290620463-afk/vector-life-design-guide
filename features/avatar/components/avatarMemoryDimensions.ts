import type { CognitiveObject } from '../types';

export type SelfCategory =
  | 'profile'
  | 'preference_boundary'
  | 'value_motivation'
  | 'ability_condition';
export type ArchiveScope = 'self' | 'pattern' | 'changes';
export type PatternDimension = 'understanding' | 'choice' | 'action_relation';
export type MemoryDimension = SelfCategory | PatternDimension | 'updates';

export const SELF_DIMENSIONS = [
  { id: 'profile' as const, label: '基础与处境', description: '我当前的角色、背景与重要关系' },
  {
    id: 'value_motivation' as const,
    label: '价值与动力',
    description: '我在意什么，什么值得我投入',
  },
  {
    id: 'preference_boundary' as const,
    label: '偏好与边界',
    description: '什么方式适合我，什么代价不接受',
  },
  {
    id: 'ability_condition' as const,
    label: '能力与条件',
    description: '我已有的能力、资源与当前限制',
  },
];

export const PATTERN_DIMENSIONS = [
  {
    id: 'understanding' as const,
    label: '理解与判断',
    description: '我怎样理解事情，通常依据什么判断',
  },
  { id: 'choice' as const, label: '选择与取舍', description: '面对冲突时，我往往优先保住什么' },
  {
    id: 'action_relation' as const,
    label: '行动与关系',
    description: '我在行动、情绪与关系中的常见倾向',
  },
];

export const selfCategoriesForMemory = (memory: CognitiveObject): SelfCategory[] => {
  const categories: Record<string, SelfCategory> = {
    foundation_situation: 'profile',
    preferences_boundaries: 'preference_boundary',
    values_motivation: 'value_motivation',
    capabilities_conditions: 'ability_condition',
  };
  return categories[memory.category] ? [categories[memory.category]] : [];
};

export function matchesPatternDimension(memory: CognitiveObject, dimension: PatternDimension) {
  return (
    memory.category ===
    (
      {
        understanding: 'understanding_judgment',
        choice: 'choices_tradeoffs',
        action_relation: 'actions_relationships',
      } as const
    )[dimension]
  );
}
