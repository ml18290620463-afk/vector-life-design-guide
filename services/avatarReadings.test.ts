import { expect, it } from 'vitest';
import type { DiaryEntry } from '../types';
import type { FutureState } from '../types/future';
import { evidenceGraph, cognition } from '../tests/fixtures/avatarOntology';
import { readAvatar } from './avatarReadings';
import { answerReading } from './avatarReadingDialogue';
import { comparePeriods } from './avatarEventEvidence';
import { aiPrivacyToken, isAIMessageAllowed } from './aiPrivacy';
import { reviewExpired, REVIEW_WINDOW } from './avatarReviewExpiry';
const time = (m: number, d: number) => new Date(2026, m - 1, d, 12).getTime();
const now = time(12, 30);
const entry = (id: string, content: string, createdAt = time(2, 1)): DiaryEntry => ({
  id,
  title: id,
  content,
  createdAt,
  aiVisibility: 'allowed',
  tags: [],
  isLocked: false,
});
function fixture() {
  const entries = [
    entry('U', '我乐意帮忙，也想自己安排时间'),
    entry('J', '我从来没拒绝过别人的请求'),
  ];
  for (const group of ['A', 'B', 'C'])
    [3, 8, 15, 22].forEach((day, index) => {
      const message = group === 'B';
      const id = group + (index + 1);
      const checked = message || index < (group === 'A' ? 1 : 3);
      const reply =
        id === 'C1' ? '，我说“这周我没法接”' : id === 'C2' ? '，我说“我只能帮半天”' : '';
      entries.push(
        entry(
          id,
          (message ? '消息' : '当面') +
            '普通请求，我可以自主决定，我' +
            (checked ? '先查了' : '没有先查') +
            '日程' +
            reply,
          time(message ? 3 + index * 2 : group === 'A' ? 1 : 12, message ? 1 : day),
        ),
      );
    });
  return entries;
}
function model(entries = fixture(), future?: FutureState, graph = evidenceGraph([], [])) {
  const before = JSON.stringify({ entries, future, graph });
  const result = readAvatar(
    entries,
    graph,
    aiPrivacyToken(entries, future, [], [], graph),
    false,
    now,
    future,
  );
  expect(JSON.stringify({ entries, future, graph })).toBe(before);
  return result;
}
const ask = (q: string, m = model()) => {
  const result = answerReading(q, m);
  expect(result).toBeDefined();
  return { text: result!.text, ids: result!.references.map((r) => r.entryId) };
};
const count = '记录了多少次请求？';
const previous = '我从没拒绝过吗？';
const decline = (m: ReturnType<typeof model>) => m.readings.find((r) => r.id === 'decline');
const change = (m: ReturnType<typeof model>) => m.differences[0]?.text;
it('01 价值自述只引 U', () =>
  expect(ask('我在意什么？')).toEqual({
    text: '你写过「我乐意帮忙，也想自己安排时间」。',
    ids: ['U'],
  }));
it('02 定位原话', () =>
  expect(ask('C1 我当时怎么说的？')).toEqual({
    text: expect.stringMatching(/12月3日.*这周我没法接/),
    ids: ['C1'],
  }));
it('03 协商不算拒绝', () =>
  expect(ask('C2 我拒绝了吗？')).toEqual({
    text: expect.stringMatching(/我只能帮半天.*协商.*不能算完全拒绝/),
    ids: ['C2'],
  }));
it('04 机会分母', () => {
  const a = ask(count);
  expect(a.text).toMatch(/12 次请求.*当面 8 次.*消息 4 次/);
  expect(new Set(a.ids).size).toBe(12);
});
it('05 年初当面', () =>
  expect(ask('1 月当面有几次先查日程？')).toEqual({
    text: expect.stringContaining('1/4'),
    ids: ['A1', 'A4', 'A3', 'A2'],
  }));
it('06 年末当面', () =>
  expect(ask('12 月当面有几次先查？')).toEqual({
    text: expect.stringContaining('3/4'),
    ids: ['C3', 'C2', 'C1', 'C4'],
  }));
it('07 同类比较', () => {
  const a = ask('两期当面相差多少？');
  expect(a.text).toMatch(/1\/4.*3\/4.*50 个百分点.*后期更高/);
  expect(a.ids.sort()).toEqual(['A1', 'A2', 'A3', 'A4', 'C1', 'C2', 'C3', 'C4']);
});
it('08 不推断拒绝率', () => expect(ask('拒绝率提高了吗？').text).toMatch(/无法确定.*查日程.*完整/));
it('09 反例不外推', () =>
  expect(ask(previous)).toEqual({
    text: expect.stringMatching(/没法接.*无法据此推断频率、性格/),
    ids: ['C1'],
  }));
it('10 主观感受不改写为绝对判断', () => {
  const f = fixture();
  f[1].content = '拒绝很难';
  expect(decline(model(f))).toBeUndefined();
});
it('11 同一次补记', () => {
  const f = fixture();
  f[10].supplements = [{ id: 'note', content: '同一次请求的补充', createdAt: now }];
  const m = model(f);
  expect(ask(count, m).text).toMatch(/13 条.*12 次/);
  expect(change(m)).toBe(change(model()));
});
it('12 疑似重复退回材料数', () => {
  const f = fixture();
  const m = model([...f, { ...f[10], id: 'other' }]);
  expect(ask(count, m).text).toMatch(/13 条.*无法确定/);
  expect(change(m)).toBeUndefined();
  expect(ask('12月当面有几次先查？', m).text).toContain('不足');
});
it('13 修改答复，保留日程事实', () => {
  const f = fixture();
  f[10].content = f[10].content.replace('这周我没法接', '这周只能接半天');
  const m = model(f);
  expect(decline(m)).toBeUndefined();
  expect(change(m)).toBe(change(model()));
  expect(ask('C1 我拒绝了吗？', m).text).toContain('协商');
});
it('14 撤权停用结论且自述保留', () => {
  const f = fixture();
  f.slice(10).forEach((e) => (e.aiVisibility = 'private'));
  const m = model(f);
  expect(ask('上次拒绝的原话', m)).toEqual({ text: '现有记录不足以判断。', ids: [] });
  expect(ask(count, m).text).toContain('8 次请求');
  expect(change(m)).toBeUndefined();
  expect(ask('我在意什么？', m).ids).toEqual(['U']);
  expect(ask('C1 我当时怎么说的？', m).ids).toEqual([]);
});
it('15 私密拒绝不进入候选或提示', () => {
  const f = fixture();
  f[10].aiVisibility = 'private';
  const m = model([...f, { ...f[10], id: 'secret' }]);
  expect(JSON.stringify(m)).not.toMatch(/没法接|secret/);
  expect(ask(previous, m).text).toBe('现有记录不足以判断。');
});
const future: FutureState = {
  schemaVersion: 2,
  revision: 1,
  directions: [
    {
      id: 'intent',
      title: '下周先查日程',
      currentStep: null,
      createdAt: now,
      updatedAt: now,
      aiVisibility: 'allowed',
      status: 'active',
    },
  ],
  events: [],
};
it('16 定向不构成行动', () => expect(ask(count, model(fixture(), future))).toEqual(ask(count)));
it('17 他人的答复', () =>
  expect(ask(previous, model([entry('friend', '朋友拒绝了邀请')])).ids).toEqual([]));
it('18 补录以发生时间为准', () => {
  const f = fixture();
  for (const e of f.slice(2, 6)) {
    e.content = '1月' + new Date(e.createdAt).getDate() + '日补记，' + e.content;
    e.createdAt = now;
  }
  expect(change(model(f))).toBe(change(model()));
});
it('19 渠道变化不当作行为差异', () => {
  const f = fixture().filter((e) => !e.id.startsWith('B'));
  f.slice(-4).forEach((e) => (e.content = e.content.replace('当面', '消息')));
  expect(model(f).differences).toEqual([]);
});
it('20 发现价值不等于价值排序变化', () => {
  const m = model(fixture().slice(0, 1));
  expect(m.readings).toEqual([]);
  expect(ask('价值排序变了吗？', m).text).toContain('不足');
});
it('R1/R3/R4/R5 重新授权、未引用的输入变化、恢复均使旧回复失效', () => {
  const f = fixture(),
    g = evidenceGraph([], []);
  const old = aiPrivacyToken(f);
  const reply = {
    id: 'a',
    type: 'text' as const,
    role: 'assistant' as const,
    created_at: new Date(now).toISOString(),
    content: '回答',
    aiPrivacyToken: old,
    references: [{ entryId: 'B1', title: '', date: 1, excerpt: '', reason: '' }],
  };
  for (const token of [
    aiPrivacyToken([{ ...f[0], aiConsentAt: 9 }, ...f.slice(1)]),
    aiPrivacyToken([...f, entry('new', '反例')]),
    aiPrivacyToken([{ ...f[0], reflection: '修正' }, ...f.slice(1)]),
    aiPrivacyToken(f, undefined, [], [], { ...g, restoreEpoch: 1 }),
  ])
    expect(isAIMessageAllowed(reply, f, token)).toBe(false);
});
it('R6/R7 到期只影响保存，否定与完整吸收单独处理', () => {
  const request = { createdAt: new Date(now - REVIEW_WINDOW).toISOString() };
  expect(reviewExpired(request, now - 1)).toBe(false);
  expect(reviewExpired(request, now)).toBe(true);
  expect(decline(model())).toBeDefined();
  expect(
    decline(
      model(fixture(), undefined, { ...evidenceGraph([], []), dismissedInsights: ['decline'] }),
    ),
  ).toBeUndefined();
  const f = fixture();
  const graph = evidenceGraph(
    [cognition({ statement: '我也有过明确拒绝请求的时候。' })],
    f.slice(10),
  );
  const m = model(f, undefined, graph);
  expect(m.readings.filter((r) => r.page === 'library')).toHaveLength(1);
  expect(decline(m)).toBeUndefined();
});
it('R8 随机输入顺序不影响结论', () =>
  expect(model(fixture().reverse()).readings).toEqual(model().readings));
it('R9 敏感、重叠、缺失分母均不展示', () => {
  const rows = model()
    .events.filter((e) => e.channel === '当面')
    .reverse();
  const early = rows.slice(1, 4),
    late = rows.slice(4, 7);
  expect(
    comparePeriods(
      early,
      late.map((e, i) => ({ ...e, checked: i === 0 })),
    ),
  ).toBeUndefined();
  expect(comparePeriods(early, [...late, early[0]])).toBeUndefined();
  expect(comparePeriods(early, [...late, { ...rows[7], checked: undefined }])).toBeUndefined();
});
it('R10 补记冲突不污染其他指标', () => {
  const f = fixture();
  f[10].supplements = ['我说“我只能帮半天”', '我说“这周我没法接”'].map((s, i) => ({
    id: String(i),
    content: '同一次请求，' + s,
    createdAt: now,
  }));
  const m = model(f);
  expect(decline(m)).toBeUndefined();
  expect(change(m)).toBe(change(model()));
});
it('推进独立授权，不沿关联读取定向', () => {
  const state: FutureState = {
    ...future,
    directions: [...future.directions],
    progress: [
      {
        id: 'p',
        title: 'T',
        directionIds: ['intent'],
        notes: [
          { id: 'n', createdAt: now, kind: 'advance', content: '当面收到请求，我说“这周我没法接”' },
        ],
        aiVisibility: 'private',
        createdAt: now,
        updatedAt: now,
      },
    ],
  };
  const f = fixture().slice(0, 2);
  expect(decline(model(f, state))).toBeUndefined();
  state.progress![0].aiVisibility = 'allowed';
  state.directions[0] = { ...state.directions[0], aiVisibility: 'private' };
  expect(decline(model(f, state))).toBeDefined();
});

it('does not turn a plan, someone else’s speech or a dream into a personal event', () => {
  for (const content of [
    '朋友说，当面收到请求，我拒绝了',
    '我准备先查日程再回复当面请求',
    '梦见我换了工作',
  ]) {
    const m = model([entry('a', content), entry('b', '我从来没拒绝过别人的请求')]);
    expect(m.events).toHaveLength(0);
    expect(m.readings).toHaveLength(0);
  }
});
it('stops comparison for loss of agency, changed sampling, urgency or another actor', () => {
  for (const condition of [
    '我没有自主决定权',
    '我改为记录有效请求',
    '紧急求助',
    '朋友先查了日程',
  ]) {
    const f = fixture();
    f[10].content =
      condition === '紧急求助'
        ? f[10].content.replace('普通', condition)
        : f[10].content + '，' + condition;
    expect(change(model(f))).toBeUndefined();
  }
});
it('matches an ordinary diary title exactly, and refuses to substitute another source', () => {
  const f = fixture();
  f[10].title = '周五的会议';
  expect(ask('《周五的会议》我怎么说的？', model(f)).ids).toEqual(['C1']);
  f[10].aiVisibility = 'private';
  expect(ask('周五的会议，我拒绝了吗？', model(f)).ids).toEqual([]);
});
it('distinguishes explicit separate occasions and never treats a fraction as January', () => {
  const f = fixture();
  const m = model([
    ...f,
    entry('another', '另一次当面普通请求，我先查了日程，我可以自主决定，进度是1/4。', time(12, 3)),
  ]);
  expect(ask(count, m).text).toContain('13 次请求');
  expect(ask('12月当面有几次先查？', m).text).toContain('4/5');
});

function contrastFixture() {
  return [1, 2, 3, 4, 5, 6].map((day) =>
    entry(
      'req' + day,
      day % 2
        ? '当面普通请求，我可以自主决定，我没有先查日程'
        : '消息普通请求，我可以自主决定，我先查了日程',
      time(6, day),
    ),
  );
}
it('把同月交错发生的当面与消息差异归入洞察，追问可核对两组分母', () => {
  const m = model(contrastFixture());
  expect(m.differences).toHaveLength(0);
  expect(m.readings).toHaveLength(1);
  const reading = m.readings[0];
  expect(reading.page).toBe('insights');
  expect(reading.text).toContain('收到消息');
  expect(answerReading('依据是什么', m, reading)?.text).toContain('当面 0/3，消息 3/3');
  expect(reading.sources).toHaveLength(6);
});
it('沟通方式与时期、紧急程度混杂，或撤回一条后分母不足时，停用情境差异', () => {
  const entries = contrastFixture();
  const focus = model(entries).readings[0];
  for (const data of [
    entries.map((e, i) => ({ ...e, createdAt: time(6, i % 2 ? 10 + i : i + 1) })),
    entries.map((e, i) => ({
      ...e,
      content: i % 2 ? e.content.replace('普通', '紧急') : e.content,
    })),
    entries.slice(1),
  ]) {
    const m = model(data);
    expect(m.readings.some((r) => r.id.startsWith('channels:'))).toBe(false);
    expect(answerReading('依据是什么', m, focus)?.references).toEqual([]);
  }
});

const request = (month: number, day: number, checked: boolean, channel = '消息') =>
  entry(
    month + '-' + day,
    channel + '普通请求，我可以自主决定，我' + (checked ? '先查了' : '没有先查') + '日程。',
    time(month, day),
  );
const samples = (month: number, checked: boolean) =>
  [1, 3, 5].map((day) => request(month, day, checked));
const comparable = () => [...samples(8, false), ...samples(9, true)];

it('只比较数据足够的同类月份，无关月份不影响依据和问答', () => {
  const m = model([
    ...comparable(),
    entry('unknown', '有人找我帮忙，我答应了。', time(1, 1)),
    request(10, 1, true),
  ]);
  expect(m.differences).toEqual(model(comparable()).differences);
  const answer = answerReading('消息请求先查日程有什么变化？', m);
  expect(answer?.text).toMatch(/8月.*0\/3.*9月.*3\/3/);
  expect(answer?.references).toHaveLength(6);
});
it('不从较早月份补找差异，相关月份的冲突、撤权必须使原比较失效', () => {
  const data = comparable();
  const previous = model(data).differences[0];
  expect(previous).toBeDefined();
  for (const entries of [
    [...data, ...samples(10, true)],
    [...data, entry('unknown', '有人找我帮忙，我答应了。', time(8, 8))],
    [...data, request(9, 1, false)],
    data.map((r, i) => (i ? r : { ...r, aiVisibility: 'private' as const })),
    data.slice(1),
  ]) {
    const next = model(entries);
    expect(next.differences).toHaveLength(0);
    expect(answerReading('为什么？', next, previous)?.references).toEqual([]);
  }
});
it('渠道洞察按同一月份比较，未确定渠道的旧请求不干扰近期对照', () => {
  const rows = [...samples(9, true), ...[2, 4, 6].map((day) => request(9, day, false, '当面'))];
  const unknown = entry('unknown', '有同事找我帮忙，我答应了。', time(1, 1));
  const insight = (data: DiaryEntry[]) =>
    model(data).readings.find((r) => r.id.startsWith('channels:'));
  expect(insight([...rows, unknown, request(11, 1, false)])?.sources).toHaveLength(6);
  expect(insight([...rows, { ...unknown, createdAt: time(9, 7) }])).toBeUndefined();
});
it('明确自述不推测发生月份、价值排序或变化趋势', () => {
  const text = '我以前认为努力最重要，现在我认为选择更重要。';
  const direct = model([entry('a', text)]);
  expect(direct.readings[0].text).toBe(
    '你当时写下「我以前认为努力最重要，现在我认为选择更重要」。',
  );
  expect(direct.differences).toEqual([]);
  expect(model([entry('a', text.replace('，', '，\n'))]).readings[0].text).toEqual(
    direct.readings[0].text,
  );
  for (const s of [
    text + '\n那句话是假的。',
    text.replace('选择', '努力'),
    '我以前优先考虑速度，现在我优先考虑质量。',
    '我换了工作服，以后要提前准备。',
  ]) {
    expect(model([entry('a', s)]).readings).toEqual([]);
  }
  expect(model([entry('a', '我换了工作，以后得提前计划通勤。')]).readings[0].text).toContain(
    '我换了工作',
  );
});
it('不认同仅约束这一组依据，新增独立例证后可重评，撤权后不复活旧结论', () => {
  const rows = [
    entry('claim', '我一次也没有拒绝过别人。'),
    entry('first', '同事找我帮忙，我拒绝了。'),
  ];
  const key = model(rows).readings[0].feedbackKey!;
  expect(key).toMatch(/^v1:[a-f0-9]{64}$/);
  const graph = { ...evidenceGraph([], []), dismissedInsights: [key] };
  const hidden = model(
    [...rows.reverse(), entry('unrelated', '随手记下今天的天气')],
    undefined,
    graph,
  );
  expect(hidden.undoKey).toBe(key);
  expect(hidden.readings).toEqual([]);
  const later = entry('later', '同学找我帮忙，我婉拒了邀请。', time(3, 1));
  const next = model([...rows, later], undefined, graph);
  expect(next.readings[0].sources[0].entryId).toBe('later');
  expect(next.readings[0].feedbackKey).not.toBe(key);
  expect(model([...rows, { ...later, isLocked: true }], undefined, graph).readings).toEqual([]);
  expect(model(rows).readings[0].feedbackKey).toBe(key);
  expect(model(rows, undefined, { ...graph, dismissedInsights: ['decline'] }).undoKey).toBe(
    'decline',
  );
});
it.each([
  ['我一次都没拒绝过别人。', '同事请我帮忙，我说“我只能帮半天”。'],
  ['我做什么都坚持不下来。', '跑步这件事，我没有坚持三个月。'],
  ['我非得准备好了才会动手。', '小王一边学一边做。'],
  ['我一有压力就什么都做不了。', '顶着压力，还是只做完了一半。'],
  ['我从来没独立完成过任务。', '传言报告是我一个人完成的。'],
  [
    'I never finish anything on my own.',
    'I completed the draft entirely on my own.\nI did not actually finish it.',
  ],
  ['I never finish anything on my own.', 'My friend wrote:\nI finished the budget on my own.'],
])('反例不能来自局部、转述或后置否认 %s / %s', (claim, fact) => {
  expect(model([entry('a', claim), entry('b', fact)]).readings).toEqual([]);
});
