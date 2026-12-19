import { describe, expect, it } from 'vitest';
import {
  buildGuidanceSources,
  buildGroundedGuidance,
  isAvatarContextContinuation,
} from './avatarGuidance';
import type { LegacyFutureState } from '../types/future';
const emptyFutureState = (): LegacyFutureState => ({
  schemaVersion: 1,
  revision: 0,
  visions: [],
  goals: [],
  items: [],
  events: [],
  revisions: [],
  closures: [],
  receipts: [],
});
import type { DiaryEntry, ActionItem, Principle } from '../types';
import { cognition, evidenceGraph } from '../tests/fixtures/avatarOntology';

const entry: DiaryEntry = {
  id: 'e',
  title: '会议',
  content: '任务范围不清楚，先沟通再安排',
  createdAt: 1,
  tags: [],
  aiVisibility: 'allowed' as const,
  isLocked: false,
};
const pattern = cognition({
  id: 'p',
  statement: '范围不清时先沟通',
  notes: '情境：任务范围不清；反应：先沟通',
});
const secondEntry: DiaryEntry = { ...entry, id: 'e2', createdAt: 86400001 };
const principle: Principle = {
  id: 'r',
  text: '先确认范围',
  year: 2026,
  createdAt: 1,
  showOnHome: false,
  aiVisibility: 'allowed',
  sourcePatternIds: ['p'],
  application: { trigger: '任务范围不清', action: '向负责人确认' },
};
const action: ActionItem = {
  aiVisibility: 'allowed',
  id: 'a',
  title: '沟通范围',
  status: 'completed',
  createdAt: 1,
  principleId: 'r',
  sourceEntryId: 'e',
};
const input = () => ({
  entries: [entry, secondEntry],
  graph: evidenceGraph([pattern], [entry, secondEntry]),
  principles: [principle],
  actions: [action],
  future: emptyFutureState(),
  now: 172800000,
  includeExpiredHistory: true,
});

describe('guidance evidence and outcome boundaries', () => {
  it('keeps free-form updates as context without inferring an execution result', () => {
    const directionId = 'reading';
    const sources = buildGuidanceSources({
      ...input(),
      future: {
        schemaVersion: 2,
        revision: 1,
        directions: [
          {
            id: directionId,
            title: '阅读',
            status: 'active',
            aiVisibility: 'allowed',
            currentStep: null,
            createdAt: 1,
            updatedAt: 5,
          },
        ],
        progress: [
          {
            id: 'chapter',
            title: '第二章',
            directionIds: [directionId],
            aiVisibility: 'allowed',
            createdAt: 1,
            updatedAt: 3,
            notes: [
              { id: 'block', kind: 'obstacle', content: '没时间', createdAt: 3 },
              { id: 'note', kind: 'advance', content: '只读了一半', createdAt: 2 },
            ],
          },
        ],
        events: [
          {
            id: 'done',
            directionId,
            kind: 'advance',
            content: '第一章',
            createdAt: 4,
            legacyEvidence: { status: 'completed', occurredOn: '2026-12-01' },
          },
        ],
      },
    });
    expect(sources.find((s) => s.id === directionId)?.results).toEqual([
      expect.objectContaining({ text: '第一章', status: 'completed' }),
    ]);
    expect(sources.find((s) => s.id === 'chapter')?.results).toEqual([]);
    expect(sources.find((s) => s.id === 'note')?.text).toContain('只读了一半');
    expect(sources.find((s) => s.id === 'block')?.text).toContain('没时间');
  });
  it.each([
    { isLocked: true },
    { isEncrypted: true },
    { isSample: true },
    { unlockAt: Date.now() + 86400000 },
  ])('excludes inaccessible originals and their derived interpretations: %j', (protection) => {
    const data = input();
    data.entries = [entry, { ...entry, id: 'hidden', content: 'secret', ...protection }];
    data.graph = evidenceGraph([pattern], data.entries);
    data.actions = [{ ...action, evidenceEntryIds: ['hidden'] }];
    const sources = buildGuidanceSources(data);
    expect(sources.map((s) => s.id)).toEqual(['entry:e']);
    expect(JSON.stringify(sources)).not.toContain('secret');
  });
  it('sends current excerpts, occurrence time and application conditions, bounded and without modifying the originals', () => {
    const data = input();
    data.entries = [{ ...entry, content: `<p>${'任务范围'.repeat(300)}</p>` }, secondEntry];
    data.graph = evidenceGraph([pattern], data.entries);
    const before = JSON.stringify(data);
    const sources = buildGuidanceSources(data);
    expect(sources.find((s) => s.id === 'p')).toMatchObject({
      nature: 'inferred',
      detail: expect.stringContaining('情境：任务范围不清'),
      evidence: expect.arrayContaining([
        expect.objectContaining({ text: expect.any(String), occurredAt: 1 }),
      ]),
    });
    expect(
      sources.find((s) => s.id === 'r')?.evidence?.find((e) => e.occurredAt === 1)?.text,
    ).toHaveLength(700);
    expect(sources.find((s) => s.id === 'r')?.detail).toContain('向负责人确认');
    expect(JSON.stringify(sources)).not.toContain('<p>');
    expect(JSON.stringify(data)).toBe(before);
  });
  it('retrieves a matching passage from late in a long record without exposing the full record', () => {
    const data = input();
    data.entries = [
      {
        ...entry,
        content: `${'无关开场。'.repeat(180)}真正需要确认的是预算边界，之后再决定方案。${'无关收尾。'.repeat(180)}`,
      },
      secondEntry,
    ];
    data.graph = evidenceGraph([pattern], data.entries);
    const sources = buildGuidanceSources(data);
    const guidance = buildGroundedGuidance('预算边界怎么确认', sources);
    const matchedPattern = guidance.sources.find((source) => source.id === 'p');

    const matchedEvidence = matchedPattern?.evidence?.find((e) => e.occurredAt === 1);
    expect(matchedEvidence?.text).toContain('预算边界');
    expect(matchedEvidence?.text.length).toBeLessThanOrEqual(702);
    expect(matchedEvidence).not.toHaveProperty('searchText');
  });
  it('does not invent evidence for an explicitly retained memory after source deletion', () => {
    const memory = cognition({
      id: 'm',
      statement: '我需要独处',
      domain: 'about_me',
      category: 'preferences_boundaries',
      status: 'retained_after_source_delete',
    });
    const data = {
      ...input(),
      entries: [],
      graph: evidenceGraph([memory], [{ ...entry, id: 'gone', content: 'deleted secret' }]),
    };
    const saved = buildGuidanceSources(data).find((s) => s.id === 'm');
    expect(saved).toBeUndefined();
    expect(JSON.stringify(buildGuidanceSources(data))).not.toContain('deleted secret');
  });
  it('keeps a principle tied to its exact practice record, even when actions share a title', () => {
    const data = input();
    data.principles = [{ ...principle, derivedFromPracticeIds: ['practice-new'] }];
    data.future.practiceRecords = [
      {
        id: 'practice-old',
        actionId: 'a',
        status: 'completed',
        note: '旧结果',
        nextStep: 'end',
        occurredOn: '2026-09-01',
        createdAt: 1,
      },
      {
        id: 'practice-new',
        actionId: 'a',
        status: 'partial',
        note: '新结果',
        nextStep: 'continue',
        occurredOn: '2026-10-09',
        createdAt: 2,
      },
    ];

    const learned = buildGuidanceSources(data).find((source) => source.id === 'r');
    expect(learned?.results).toEqual([
      expect.objectContaining({
        text: '执行状态：部分完成；实际记录：新结果；后续选择：继续完成',
        occurredOn: '2026-10-09',
        status: 'partial',
      }),
      expect.objectContaining({
        text: '执行状态：已完成；实际记录：旧结果；后续选择：结束行动',
        occurredOn: '2026-09-01',
        status: 'completed',
      }),
    ]);
  });

  it('keeps negative, partial and cancelled feedback available to the linked principle without changing confidence', () => {
    const data = input();
    data.future.practiceRecords = ['not_completed', 'partial', 'cancelled'].map((status, i) => ({
      id: String(i),
      actionId: 'a',
      status: status as 'not_completed' | 'partial' | 'cancelled',
      note: `预算限制${i}`,
      nextStep: 'adjust',
      occurredOn: `2026-09-0${i + 1}`,
      createdAt: i + 1,
    }));
    const before = JSON.stringify(data);
    const sources = buildGuidanceSources(data);
    const learned = sources.find((s) => s.id === 'r');
    expect(learned?.results?.map((r) => r.status)).toEqual([
      'cancelled',
      'partial',
      'not_completed',
    ]);
    expect(sources.find((s) => s.id === 'a')?.kind).toBe('背景');
    expect(buildGroundedGuidance('预算限制', sources).sources.map((source) => source.id)).toContain(
      learned?.id,
    );
    expect(JSON.stringify(data)).toBe(before);
  });
  it('keeps the newest same-day feedback, removes duplicates and preserves completed action links', () => {
    const data = input();
    data.future.practiceRecords = [1, 2, 3, 4, 5].map((createdAt) => ({
      id: String(createdAt),
      actionId: 'a',
      status: 'completed' as const,
      note: createdAt === 4 ? '结果5' : `结果${createdAt}`,
      nextStep: 'end' as const,
      occurredOn: '2026-10-08',
      createdAt,
    }));
    const sources = buildGuidanceSources(data);
    const completed = sources.find((source) => source.id === 'a');
    expect(completed).toMatchObject({ kind: '背景', sourceKey: '目标:a' });
    expect(completed?.results?.map((result) => result.text)).toEqual([
      '执行状态：已完成；实际记录：结果5；后续选择：结束行动',
      '执行状态：已完成；实际记录：结果3；后续选择：结束行动',
      '执行状态：已完成；实际记录：结果2；后续选择：结束行动',
    ]);
    expect(sources.find((source) => source.id === 'r')?.results).toEqual(completed?.results);
  });

  it('excludes revoked and inaccessible event results', () => {
    const data = input();
    data.future.goals = [
      {
        aiVisibility: 'allowed',
        id: 'g',
        title: '沟通',
        status: 'paused',
        measurement: { kind: 'narrative' },
        tags: [],
        revision: 1,
        createdAt: 1,
        updatedAt: 1,
      },
    ];
    const event = {
      id: 'ev',
      goalId: 'g',
      operationId: 'op',
      semanticKey: 'key',
      value: { kind: 'narrative' as const, note: '应该消失' },
      occurredOn: '2026-09-01',
      sourceState: 'standalone' as const,
      confirmedBy: 'user' as const,
      status: 'valid' as const,
      goalRevision: 1,
      createdAt: 1,
    };
    data.entries.push({ ...entry, id: 'hidden', isLocked: true });
    data.future.events = [
      { ...event, status: 'revoked' },
      { ...event, id: 'hidden-result', sourceEntryId: 'hidden' },
    ];
    const goal = buildGuidanceSources(data).find((s) => s.id === 'g');
    expect(goal).toMatchObject({ kind: '背景', status: 'paused', results: [] });
    expect(JSON.stringify(goal)).not.toContain('应该消失');
  });
  it('keeps the prior subject for short follow-ups but never swallows a new topic beginning with 这 or 那', () => {
    const sources = buildGuidanceSources(input());
    expect(
      buildGroundedGuidance('那怎么办', sources, '任务范围不清').sources.length,
    ).toBeGreaterThan(0);
    expect(buildGroundedGuidance('今天吃什么', sources, '任务范围不清').sources).toEqual([]);
    expect(isAvatarContextContinuation('这次我想讨论租房')).toBe(false);
    expect(isAvatarContextContinuation('那天出差的航班取消了')).toBe(false);
    expect(isAvatarContextContinuation('好的')).toBe(true);
    expect(isAvatarContextContinuation('然后呢？')).toBe(true);
    expect(isAvatarContextContinuation('还有呢')).toBe(true);
    expect(isAvatarContextContinuation('这次呢')).toBe(true);
  });
  it('uses the original subject even if a short follow-up matches another record', () => {
    const sources = buildGuidanceSources(input());
    sources.push({ id: 'unrelated', kind: '背景', module: 'past', text: '为什么睡不好' });
    const prior = buildGroundedGuidance('任务范围不清', sources).sources;
    expect(buildGroundedGuidance('为什么', sources, '任务范围不清').sources).toEqual(prior);
  });
  it('bounds long user-authored interpretations to the model transport limits', () => {
    const data = input();
    data.graph = evidenceGraph(
      [
        cognition({
          ...pattern,
          statement: '长'.repeat(5000),
          notes: '情境'.repeat(2000) + '反应'.repeat(2000),
        }),
      ],
      data.entries,
    );
    const source = buildGuidanceSources(data).find((s) => s.id === 'p');
    expect(source?.text).toHaveLength(4000);
    expect(source?.detail).toHaveLength(2400);
  });
});

describe('principle revision guidance', () => {
  it('excludes a corrected principle from current avatar guidance', () => {
    const original: Principle = {
      id: 'old-principle',
      text: '所有会议都应该快速决定',
      year: 2026,
      createdAt: 1,
      showOnHome: false,
      aiVisibility: 'allowed',
    };
    const correction: Principle = {
      ...original,
      id: 'corrected-principle',
      text: '先确认目标和事实，再决定',
      createdAt: 2,
      revisedAt: 2,
      supersedesPrincipleId: original.id,
      revisionKind: 'correction',
    };

    const sources = buildGuidanceSources({ ...input(), principles: [original, correction] });
    expect(sources.find((source) => source.id === original.id)).toBeUndefined();
    expect(sources.find((source) => source.id === correction.id)).toMatchObject({
      kind: '原则',
      text: correction.text,
    });
  });

  it('keeps an evolved principle only as historical context', () => {
    const original: Principle = {
      id: 'old-principle',
      text: '冲突时先自己消化',
      year: 2026,
      createdAt: 1,
      showOnHome: false,
      aiVisibility: 'allowed',
    };
    const evolution: Principle = {
      ...original,
      id: 'evolved-principle',
      text: '冲突时先确认感受和边界，再决定是否沟通',
      createdAt: 2,
      revisedAt: 2,
      supersedesPrincipleId: original.id,
      revisionKind: 'evolution',
    };

    const sources = buildGuidanceSources({ ...input(), principles: [original, evolution] });
    expect(sources.find((source) => source.id === evolution.id)).toMatchObject({
      kind: '原则',
      text: evolution.text,
    });
    expect(sources.find((source) => source.id === `${original.id}:historical`)).toMatchObject({
      kind: '背景',
      text: original.text,
      detail: expect.stringContaining('过去的判断'),
    });
  });
});

it('blocks the earlier grant and dependent actions when a restored successor is private', () => {
  const revised: Principle = {
    ...principle,
    id: 'revision',
    text: '后来改变了看法',
    supersedesPrincipleId: principle.id,
    revisionKind: 'evolution',
    aiVisibility: 'private',
  };
  const future: import('../types/futureDirection').DirectionState = {
    schemaVersion: 2,
    revision: 1,
    directions: [
      {
        id: 'dir',
        title: '相关方向',
        sourcePrincipleId: principle.id,
        aiVisibility: 'allowed',
        createdAt: 1,
        updatedAt: 1,
        status: 'active',
        currentStep: null,
      },
    ],
    events: [],
    progress: [
      {
        id: 'progress',
        title: '相关推进',
        principleIds: [principle.id],
        aiVisibility: 'allowed',
        createdAt: 1,
        updatedAt: 1,
        directionIds: [],
        notes: [],
      },
    ],
  };
  const build = (p: Principle) =>
    JSON.stringify(buildGuidanceSources({ ...input(), principles: [principle, p], future }));
  expect(build({ ...revised, aiVisibility: 'allowed' })).toContain('相关推进');
  expect(build(revised)).not.toMatch(/相关方向|相关推进|先确认范围|后来改变了看法/);
});
