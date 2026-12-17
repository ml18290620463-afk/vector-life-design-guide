import { describe, expect, it } from 'vitest';
import {
  buildGuidanceSources,
  buildGroundedGuidance,
  detectAvatarConversationIntent,
  extractAvatarName,
  GUIDANCE_STARTERS,
  isHistoricalAvatarQuestion,
} from './avatarGuidance';
import { stateFrom, emptyFutureState } from './futureRepository';
import type { CognitiveObject } from '../features/avatar/types';
import { cognition, evidenceGraph } from '../tests/fixtures/avatarOntology';
import type { Principle } from '../types';

const pattern = cognition({ id: 'pattern', statement: '面对登山安排，我会反复推迟出发' });
const principle: Principle = {
  id: 'principle',
  text: '先做力所能及的一步',
  year: 2026,
  createdAt: 1,
  showOnHome: false,
  aiVisibility: 'allowed',
  sourcePatternIds: ['pattern'],
};
const fixture = () => {
  const entries = [
    {
      id: 'entry',
      title: '登山',
      content: '推迟出发',
      tags: [],
      createdAt: 1,
      aiVisibility: 'allowed' as const,
      isLocked: false,
    },
  ];
  entries.push({ ...entries[0], id: 'entry2', createdAt: 86400001 });
  return {
    entries,
    graph: evidenceGraph([pattern], entries),
    principles: [principle],
    actions: [],
    future: emptyFutureState(),
  };
};

describe('read-only avatar guidance', () => {
  it.each([
    'last year',
    'last month',
    'last week',
    'before',
    'used to',
    'previously',
    'earlier',
    'back then',
    'compared to',
    'changed',
    'past',
    'history',
    'similar experience',
    'LAST YEAR',
    'What changed?',
    'How was it before?',
    '相比去年',
    '回看以前',
    '过去发生什么',
    '去年和现在相比',
  ])('recognizes historical intent in Chinese and English: %s', (question) => {
    expect(isHistoricalAvatarQuestion(question)).toBe(true);
  });
  it('uses only confirmed patterns with authorized extant evidence', () => {
    const input = fixture();
    input.graph = evidenceGraph(
      [
        pattern,
        cognition({ ...pattern, id: 'pending', status: 'candidate' }),
        cognition({ ...pattern, id: 'deleted' }),
        cognition({ ...pattern, id: 'kept', status: 'retained_after_source_delete' }),
      ],
      input.entries,
    );
    input.graph.edges = input.graph.edges.map((e) =>
      e.fromId === 'deleted' ? { ...e, toId: 'gone' } : e,
    );
    expect(
      buildGuidanceSources(input)
        .filter((s) => s.kind === '模式')
        .map((s) => s.id),
    ).toEqual(['pattern']);
  });
  it('connects a pattern and its chosen principle without changing either', () => {
    const input = fixture();
    const before = JSON.stringify(input);
    const result = buildGroundedGuidance('登山时我会推迟出发', buildGuidanceSources(input));
    expect(result.sources.map((s) => s.kind)).toEqual(['模式', '原则']);
    expect(JSON.stringify(input)).toBe(before);
    expect(result.text).not.toContain('你应该');
  });
  it('keeps a requested period bounded to dated evidence and historical validity', () => {
    const sources = [
      {
        id: 'march',
        kind: '背景' as const,
        text: '三月的项目复盘',
        module: 'past' as const,
        evidence: [{ text: '三月项目复盘', occurredAt: new Date(2026, 2, 12).getTime() }],
      },
      {
        id: 'may',
        kind: '背景' as const,
        text: '五月的项目复盘',
        module: 'past' as const,
        evidence: [{ text: '五月项目复盘', occurredAt: new Date(2026, 4, 12).getTime() }],
      },
    ];
    const result = buildGroundedGuidance('2026年3月项目复盘', sources, undefined, {
      range: { start: new Date(2026, 2, 1).getTime(), end: new Date(2026, 3, 1).getTime() },
      preferredSourceIds: ['march'],
    });
    expect(result.sources.map((source) => source.id)).toEqual(['march']);
  });
  it('keeps two independent matching diary records rather than treating one as the whole period', () => {
    const sources = ['one', 'two'].map((id, index) => ({
      id,
      kind: '背景' as const,
      text: `项目复盘 ${index + 1}`,
      module: 'past' as const,
      evidence: [
        { text: `项目复盘 ${index + 1}`, occurredAt: new Date(2026, 2, index + 1).getTime() },
      ],
    }));
    expect(
      buildGroundedGuidance('项目复盘', sources, undefined, {
        preferredSourceIds: ['one', 'two'],
      }).sources.map((source) => source.id),
    ).toEqual(['one', 'two']);
  });
  it('offers useful starter context and refuses unrelated confident claims', () => {
    const sources = buildGuidanceSources(fixture());
    expect(buildGroundedGuidance(GUIDANCE_STARTERS[0], sources).sources.length).toBe(2);
    expect(buildGroundedGuidance('今天吃什么', sources).sources).toEqual([]);
    expect(buildGroundedGuidance('今天吃什么', sources).text).toContain('不能装作知道答案');
    expect(buildGroundedGuidance('继续', sources, GUIDANCE_STARTERS[0]).sources.length).toBe(2);
  });
  it('keeps general avatar replies conversational instead of exposing extraction panels', () => {
    const text = buildGroundedGuidance('登山时我会推迟出发', buildGuidanceSources(fixture())).text;
    expect(text).not.toContain('可以一起对照');
    expect(text).not.toContain('模式「');
    expect(text).not.toContain('原则「');
    expect(text).not.toContain('已识别');
    expect(text).not.toContain('你应该');
  });
  it('responds to identity, naming, and action intent like a conversational avatar', () => {
    expect(buildGroundedGuidance('你叫什么名字', buildGuidanceSources(fixture())).text).toContain(
      '我是 VECTOR',
    );
    expect(buildGroundedGuidance('以后叫你小鹿', buildGuidanceSources(fixture())).text).toContain(
      '确认保存',
    );
    expect(extractAvatarName('以后叫你小鹿')).toBe('小鹿');
    const actionReply = buildGroundedGuidance(
      '我想明天去爬山',
      buildGuidanceSources(fixture()),
    ).text;
    expect(actionReply).toContain('不替你直接安排');
    expect(actionReply).toContain('接下来的一步');
  });
  it('responds to simple greetings without falling back to a mechanical guidance template', () => {
    const sources = buildGuidanceSources(fixture());
    expect(detectAvatarConversationIntent('你好')).toBe('smalltalk');

    const hello = buildGroundedGuidance('你好', sources).text;
    expect(hello).toContain('我在');
    expect(hello).not.toContain('不急着往旧记录上套');
    expect(hello).not.toContain('已识别');
    expect(hello).not.toContain('你应该');

    const areYouThere = buildGroundedGuidance('在吗', sources).text;
    expect(areYouThere).toContain('在');
    expect(areYouThere).toContain('你的节奏');
    expect(areYouThere).not.toContain('不急着往旧记录上套');
  });

  it('keeps talking usefully when there is no saved answer or matching memory', () => {
    const sources = buildGuidanceSources(fixture());

    const dinner = buildGroundedGuidance('我不知道今天晚上吃什么', sources).text;
    expect(dinner).toContain('不能装作知道答案');
    expect(dinner).toContain('省事');
    expect(dinner).toContain('热');
    expect(dinner).not.toContain('不急着往旧记录上套');
    expect(dinner).not.toContain('我在听。你不用整理成问题');

    expect(detectAvatarConversationIntent('你现在又开始胡说')).toBe('complaint');
    const complaint = buildGroundedGuidance('你现在又开始胡说', sources).text;
    expect(complaint).toContain('你说得对');
    expect(complaint).toContain('不能装作知道');
    expect(complaint).not.toContain('不急着往旧记录上套');

    expect(detectAvatarConversationIntent('我讨厌你')).toBe('complaint');
    expect(detectAvatarConversationIntent('你太烦了')).toBe('complaint');
    const directedComplaint = buildGroundedGuidance('我讨厌你', sources).text;
    expect(directedComplaint).toContain('不是在给我补资料');
    expect(directedComplaint).toContain('不满');
    expect(directedComplaint).toContain('不会当成“用户长期讨厌分身”的记忆保存');
    expect(directedComplaint).not.toContain('这里没有足够信息');
    expect(directedComplaint).not.toContain('补一句背景');
  });

  it('detects conversational intent and adjusts friend/coach proportion', () => {
    const sources = buildGuidanceSources(fixture());
    expect(detectAvatarConversationIntent('你可以做什么呢')).toBe('capability');
    expect(detectAvatarConversationIntent('你能干什么')).toBe('capability');
    expect(detectAvatarConversationIntent('你能干嘛呀')).toBe('capability');
    expect(detectAvatarConversationIntent('我现在很焦虑')).toBe('emotion');
    expect(detectAvatarConversationIntent('你建议我怎么做')).toBe('advice');
    expect(detectAvatarConversationIntent('重要选择先留出思考时间，这条原则怎么用？')).toBe(
      'advice',
    );
    expect(detectAvatarConversationIntent('我想明天去爬山')).toBe('action');

    const capability = buildGroundedGuidance('你可以做什么呢', sources).text;
    expect(capability).toContain('听你说');
    expect(capability).toContain('像朋友一样陪你');
    expect(capability).toContain('认真帮你拆');
    expect(capability).not.toContain('后台');
    expect(capability).not.toContain('偏好');
    expect(capability).not.toContain('边界');
    expect(capability).not.toContain('习惯');

    expect(buildGroundedGuidance('我现在很焦虑', sources).text).toContain('先陪你');
    expect(buildGroundedGuidance('你建议我怎么做', sources).text).toContain('可执行的选择');
  });
  it('uses confirmed avatar memories as hidden cross-module context without creating commitments', () => {
    const input = fixture();
    const sources = buildGuidanceSources({
      ...input,
      graph: evidenceGraph(
        [
          cognition({
            id: 'memory-preference',
            statement: '用户偏好简洁、少解释、直接执行的界面',
            domain: 'about_me',
            category: 'preferences_boundaries',
          }),
        ],
        input.entries,
      ),
    });

    expect(sources.find((source) => source.id === 'memory-preference')).toMatchObject({
      kind: '偏好',
      module: 'past',
    });
    expect(buildGroundedGuidance('界面需要更简洁', sources).text).not.toContain('你应该');
  });
  it('keeps plans separate from completed evidence and hides inactive plans', () => {
    const input = fixture();
    input.future.directions = [
      {
        id: 'd',
        title: '登山',
        why: '亲近自然',
        status: 'active',
        aiVisibility: 'allowed',
        currentStep: { text: '准备路线', updatedAt: 1 },
        createdAt: 1,
        updatedAt: 1,
      },
    ];
    input.future.events = [
      { id: 'e', directionId: 'd', kind: 'advance', content: '查过天气', createdAt: 1 },
    ];
    const sources = buildGuidanceSources(input);
    expect(sources.some((s) => s.text.includes('登山'))).toBe(true);
    expect(JSON.stringify(sources)).toContain('time_limited');
    expect(JSON.stringify(sources)).toContain('historical_fact');
    input.future.directions[0].status = 'paused';
    expect(buildGuidanceSources(input).some((s) => s.module === 'future')).toBe(false);
  });
});

const atomic = (overrides: Partial<CognitiveObject> = {}) =>
  cognition({
    id: 'name',
    statement: '用户为分身取名为「小树」',
    domain: 'about_me',
    category: 'preferences_boundaries',
    ...overrides,
  });

describe('six-layer recall boundaries', () => {
  it('uses the latest reviewed name independently of question keyword ranking', () => {
    const sources = buildGuidanceSources({
      ...fixture(),
      graph: evidenceGraph(
        [
          atomic(),
          atomic({
            id: 'new-name',
            statement: '用户为分身取名为「小鹿」',
            confirmedAt: new Date(2).toISOString(),
          }),
        ],
        fixture().entries,
      ),
    });
    expect(buildGroundedGuidance('你叫什么名字', sources).text).toContain(
      '我是 VECTOR，你可以叫我「小鹿」',
    );
  });
  it('does not use unreviewed, expired, future, or inferred names', () => {
    const now = Date.now();
    const sources = buildGuidanceSources({
      ...fixture(),
      graph: evidenceGraph(
        [
          atomic({ id: 'candidate', status: 'candidate' }),
          atomic({ id: 'rejected', status: 'rejected' }),
          atomic({
            id: 'expired',
            validity: {
              mode: 'staged',
              validFrom: new Date(0).toISOString(),
              validUntil: new Date(now).toISOString(),
            },
          }),
          atomic({
            id: 'future',
            validity: { mode: 'long_term', validFrom: new Date(now + 60000).toISOString() },
          }),
          atomic({
            id: 'inferred',
            domain: 'my_understanding',
            category: 'understanding_judgment',
          }),
        ],
        fixture().entries,
      ),
    });
    expect(sources.filter((s) => s.avatarName)).toHaveLength(0);
    expect(buildGroundedGuidance('你叫什么名字', sources).text).not.toContain('「小树」');
  });
  it('rechecks expiry when using previously collected context', () => {
    const sources = buildGuidanceSources({
      ...fixture(),
      now: 1,
      graph: evidenceGraph(
        [
          atomic({
            validity: {
              mode: 'staged',
              validFrom: new Date(0).toISOString(),
              validUntil: new Date(2).toISOString(),
            },
          }),
        ],
        [fixture().entries[0]],
      ),
    });
    expect(sources.some((s) => s.avatarName)).toBe(true);
    expect(buildGroundedGuidance('你叫什么名字', sources).text).not.toContain('「小树」');
  });
  it('preserves the distinction between inference, past state and unfinished plans', () => {
    for (const [nature, wording] of [
      ['inferred', '仍需验证'],
      ['state', '不能据此判断你现在的感受'],
      ['commitment', '是否完成还需要核实'],
    ] as const) {
      const sources = [
        {
          id: 'semantic-context',
          kind: '背景' as const,
          module: 'past' as const,
          text: '散步让我更平静',
          nature,
        },
      ];
      expect(buildGroundedGuidance('散步让我更平静', sources).text).toContain(wording);
    }
  });
});

it('introduces VECTOR for a greeting followed by a name question', () => {
  expect(detectAvatarConversationIntent('你好 你叫什么名字')).toBe('identity');
  expect(buildGroundedGuidance('你好 你叫什么名字', []).text).toContain('我是 VECTOR');
});

it('never resurrects deleted or private migrated actions through the legacy fallback', () => {
  const action = {
    id: 'legacy-action',
    title: '秘密计划',
    status: 'active' as const,
    aiVisibility: 'allowed' as const,
    createdAt: 1,
  };
  const input = { ...fixture(), actions: [action], future: stateFrom(undefined, [action]) };
  input.future.directions[0].aiVisibility = 'private';
  expect(JSON.stringify(buildGuidanceSources(input))).not.toContain('秘密计划');
  input.future.directions = [];
  expect(JSON.stringify(buildGuidanceSources(input))).not.toContain('秘密计划');
});

it('does not attach stale obstacles to a current plan as recent evidence', () => {
  const input = fixture();
  input.future.directions = [
    {
      id: 'd',
      title: '计划',
      status: 'active',
      currentStep: null,
      aiVisibility: 'allowed',
      createdAt: 1,
      updatedAt: 1,
    },
  ];
  input.future.events = [
    { id: 'e', directionId: 'd', kind: 'obstacle', content: '过时卡点', createdAt: 1 },
  ];
  expect(JSON.stringify(buildGuidanceSources({ ...input, now: 40 * 86400000 }))).not.toContain(
    '过时卡点',
  );
});
