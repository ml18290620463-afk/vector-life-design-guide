import { expect, it } from 'vitest';
import type { DiaryEntry } from '../types';
import { cognition, evidenceGraph } from '../tests/fixtures/avatarOntology';
import { aiPrivacyToken } from './aiPrivacy';
import { readAvatar } from './avatarReadings';
import { answerReading, recheckReadingFocus } from './avatarReadingDialogue';
import { resolveAvatarSourceEvidence, computeOntologyEvidenceGate } from './avatarSourceEvidence';

const now = new Date(2026, 11, 26).getTime();
const entry = (content: string, id = 'case'): DiaryEntry => ({
  id,
  content,
  title: id,
  tags: [],
  createdAt: now - 1000,
  isLocked: false,
  aiVisibility: 'allowed',
});
const model = (entries: DiaryEntry[], graph = evidenceGraph([], [])) =>
  readAvatar(entries, graph, aiPrivacyToken(entries, undefined, [], [], graph), false, now);
const pairs = [
  ['solo', '我从来没有独立完成过任务。', '我独立完成了这份报告'],
  ['pressure', '我一有压力就什么都做不了。', '我在压力下完成了交付'],
  ['persist', '我什么都坚持不下来。', '我坚持了三个月跑步'],
  ['start', '我总要准备好才能开始。', '我边做边学，交完了第一稿'],
  ['decline', '我从来没拒绝过别人的请求。', '同事当面找我帮忙，我说“这周我没法接”'],
];
const setup = (claim: string, text: string) => model([entry(claim, 'claim'), entry(text)]);
const insufficient = { text: '现有记录不足以判断。', references: [] };
const denials = [
  '，这话并不属实。',
  '才怪，明明是小李做的。',
  '。其实这不是真的。',
  '，只是我的想象。',
  '——这是反话。',
  '。\n更正：前面那句不是真的。',
  '；我收回刚才的话。',
  '，这只是个假设。',
  '？',
  '，开玩笑的。',
  '，事实并非如此。',
  '，这是我编的。',
];
it.each(pairs.flatMap(([id, claim, fact]) => denials.map((end) => [id, claim, fact, end])))(
  '否认和不确定 %s · %s / %s%s',
  (id, claim, fact, end) => {
    const m = setup(claim, fact + end);
    expect(m.readings).toEqual([]);
    const focus = setup(claim, fact).readings.find((r) => r.id === id);
    expect(focus).toBeDefined();
    expect(answerReading('依据是什么？', m, focus)).toEqual(insufficient);
    if (id === 'decline') expect(answerReading('我拒绝过吗？', m)).toEqual(insufficient);
  },
);
it.each(pairs)('肯定对照 %s', (id, claim, fact) => {
  const m = setup(claim, fact + '。');
  expect(m.readings.map((r) => r.id)).toEqual([id]);
  expect(answerReading('为什么？', m, m.readings[0])?.references.map((r) => r.entryId)).toEqual([
    'case',
    'claim',
  ]);
});
it.each([
  '我换了工作服。',
  '我换了工作电脑。',
  '我换了工作地点。',
  '我换了工作方式。',
  '我换了工作计划。',
  '我换了工作证。',
  '我搬到了会议室的角落。',
  '我搬到了另一张桌子旁。',
  '我搬到了窗边。',
  '我搬到了楼下的工位。',
  '我搬到了。',
  '我开始担任。',
  '他说，我换了工作。',
  '听说，我换了工作。',
  '我想象了一下，我换了工作。',
  '我换了工作才怪。',
  '我换了工作。那只是梦。',
  '我换了工作。\n上面那句是假的。',
  '我换了工作。这是真的吗？',
  '我换了工作。\n这是真的吗？',
  '假如有一天，我换了工作。',
  '我换了工作。其实是我姐姐换了工作。',
  '我换了工作，这是下个月的计划。',
])('变化不得误认 %s', (text) => expect(model([entry(text)]).readings).toEqual([]));
it.each([
  '我换了工作。',
  '我换了工作。下一步怎么办？',
  '我搬到了新住处。',
  '我搬到了上海。',
  '我从研发转岗到产品。',
  '我开始担任项目经理。',
])('明确变化 %s', (text) => {
  const m = model([entry(text)]);
  expect(m.readings[0]?.page).toBe('changes');
  expect(answerReading('为什么？', m, m.readings[0])?.text).not.toContain('怎么办');
});
it.each([
  '小李说，当面收到请求，我拒绝了。',
  '转述一下：同事找我帮忙，我拒绝了。',
  '假如有人找我帮忙，我拒绝了。',
  '我打算在收到请求时说“我不接”。',
  '同事找我帮忙，我本来想说“这周我没法接”。',
  '同事找我帮忙，我说“我不接”，但其实我答应了。',
  '朋友当面收到请求，我拒绝了。',
  '同事找我帮忙，我拒绝了这个说法。',
  '我梦到有人找我帮忙，我拒绝了。',
  '排练时，同事找我帮忙，我说“这周我没法接”。',
  '同事找我帮忙，我拒绝了，后来又答应了。',
  '同事找我帮忙，我说“这周我没法接”，我又说“我只能帮半天”。',
])('无可靠拒绝不能作答 %s', (text) => {
  const m = setup(pairs[4][1], text);
  expect(m.readings).toEqual([]);
  expect(answerReading('我拒绝过吗？', m)).toEqual(insufficient);
  expect(answerReading('《case》我拒绝了吗？', m)).toEqual(insufficient);
});
it.each([
  '同事先查了日程',
  '小王先查了日程',
  '我想先查日程',
  '我先查了日程才怪',
  '我没有先查日程，实际上我先查了日程',
])('不能确认日程 %s', (suffix) => {
  const m = model([entry('当面普通请求，我可以自主决定，' + suffix)]);
  expect(answerReading('有几次先查日程？', m)).toEqual(insufficient);
});
const report = pairs[0][2];
const source = entry(report);
const object = cognition({ domain: 'about_me', statement: report });
const graph = evidenceGraph([object], [source]);
const edges = graph.edges.filter((e) => e.type === 'EVIDENCED_BY');
it.each([
  ['编辑', { ...source, content: report + '，这话并不属实。' }],
  ['转述', { ...source, content: '朋友说：' + report }],
  ['计划', { ...source, content: '如果' + report + '就好了。' }],
  [
    '补记',
    { ...source, supplements: [{ id: 's', createdAt: now, content: '更正：上面那句不是真的。' }] },
  ],
  ['反思', { ...source, reflection: '更正：报告其实是同事完成的。' }],
  ['锁定', { ...source, isLocked: true }],
  ['撤权', { ...source, aiVisibility: 'private' as const }],
  ['删除', undefined],
] satisfies Array<[string, DiaryEntry | undefined]>)(
  '档案、确认、引用和洞察同步失效 %s',
  (_, updated) => {
    const entries = updated ? [updated] : [];
    expect(
      computeOntologyEvidenceGate(object, edges, entries, [], now).isReadyForConfirmation,
    ).toBe(false);
    expect(
      resolveAvatarSourceEvidence(
        [{ source: 'entry', id: source.id, excerpt: report }],
        entries,
        [],
        now,
      ),
    ).toEqual([]);
    const m = model([...entries, entry(pairs[0][1], 'claim')], graph);
    expect(m.readings).toEqual([]);
  },
);
it.each(['我不喜欢加班。', '我计划下周休息。', '我总要准备好才能开始。', '我没有先查日程。'])(
  '明确自述仍能作为档案原文 %s',
  (text) => {
    const e = entry(text);
    expect(model([e], evidenceGraph([{ ...object, statement: text }], [e])).readings[0]?.page).toBe(
      'library',
    );
  },
);
it('同一条中的另一件独立事实不随局部纠正丢失', () => {
  const m = setup(pairs[0][1], '我换了工作。\n' + report + '。\n这话并不属实。');
  expect(m.readings.map((r) => r.page)).toEqual(['changes']);
});
it('更正不能靠相同规则编号把追问换成另一条记录', () => {
  const claim = entry(pairs[0][1], 'claim');
  const old = model([claim, source]).readings[0];
  const m = model([claim, entry('我独立完成了另一项任务。', 'other')]);
  expect(m.readings[0].id).toBe(old.id);
  expect(answerReading('依据是什么？', m, recheckReadingFocus(old, m.readings))).toEqual(
    insufficient,
  );
});

it.each(['同事说：', '假设：', '排练台词：', '计划：', '梦里：'])('跨行上下文 %s', (prefix) => {
  const m = setup(pairs[0][1], prefix + '\n' + report + '。');
  expect(m.readings).toEqual([]);
});
it.each([
  '，这是句谎话。',
  '，并不是我一个人做的。',
  '，准确地说是团队完成的。',
  '，这句不对。',
  '，那只是愿望。',
  '，我骗你的。',
  '的一部分。',
  '就好了。',
  '吗',
])('不能仅凭句首为肯定 %s', (suffix) => {
  expect(setup(pairs[0][1], report + suffix).readings).toEqual([]);
});
it.each(['同一次请求，我没有拒绝。', '同一次请求，我后来答应了。', '同一次请求，我没说过那句话。'])(
  '补记撤销答复 %s',
  (content) => {
    const e = entry('当面普通请求，我可以自主决定，我先查了日程，我说“这周我没法接”。');
    e.supplements = [{ id: 'extra', createdAt: now, content }];
    const m = model([e, entry(pairs[4][1], 'claim')]);
    expect(m.readings).toEqual([]);
    expect(answerReading('《case》我拒绝了吗？', m)).toEqual(insufficient);
    expect(answerReading('有几次先查日程？', m)?.text).toContain('1/1');
  },
);
it.each([{ isEncrypted: true, createdAt: now }, { createdAt: now + 1 }])(
  '不可读补记不反向影响原文 %j',
  (attrs) => {
    const m = model([
      { ...source, supplements: [{ ...attrs, id: 's', content: '更正：前面那句不是真的。' }] },
      entry(pairs[0][1], 'claim'),
    ]);
    expect(m.readings.map((r) => r.id)).toEqual(['solo']);
  },
);
it('旧引用不因原句变成另一个词的前缀而保留', () => {
  const e = entry('我换了工作');
  const updated = { ...e, content: '我换了工作服。' };
  expect(
    model([updated], evidenceGraph([{ ...object, statement: e.content }], [e])).readings,
  ).toEqual([]);
});
it('明确的价值自述被撤回后不返回摘录', () => {
  expect(answerReading('我在意什么？', model([entry('我重视效率。这句话并不属实。')]))).toEqual(
    insufficient,
  );
});
it('排除其他证据不阻止核对同一组来源', () => {
  const claim = entry(pairs[0][1], 'claim');
  const old = model([source, claim, entry('天气很好', 'other')]).readings[0];
  const m = model([claim, source]);
  expect(
    answerReading('为什么？', m, recheckReadingFocus(old, m.readings))?.references,
  ).toHaveLength(2);
});

it.each([
  '才怪！',
  '这只是个玩笑。',
  '其实是团队共同完成的。',
  '不，没这回事。',
  '根本不是这样。',
  '那只是我的想象。',
  '刚才说的是反话。',
  '这只是一个梦。',
  '并非如此。',
])('换行不应切断限定语 %s', (suffix) => {
  for (const separator of ['。', '。\n']) {
    const e = { ...source, content: report + separator + suffix };
    expect(model([entry(pairs[0][1], 'claim'), e], graph).readings).toEqual([]);
  }
});

it.each(['同事说', '她告诉我：', '假设', '如果', '他写道：'])('引语换行 %s', (lead) => {
  expect(setup(pairs[0][1], lead + '\n' + report + '。').readings).toEqual([]);
});
it('重复更正不能吞掉无关的前一件事', () => {
  const m = setup(pairs[0][1], '我换了工作。\n' + report + '。\n这话并不属实。\n这句话不对。');
  expect(m.readings.map((r) => r.page)).toEqual(['changes']);
});
it('引用不得截去反向的后半句', () => {
  for (const suffix of [
    '并不是真的。',
    '是假的。',
    '是我瞎说的。',
    '这不是真的。',
    '是我杜撰的。',
  ]) {
    const e = { ...source, content: report + '，' + suffix };
    expect(model([e], graph).readings).toEqual([]);
  }
});
it.each(['我搬到了办公区。', '我搬到了会议休息区。', '我搬到了图书馆自习区。'])(
  '不把临时移动识别为搬家 %s',
  (text) => expect(model([entry(text)]).readings).toEqual([]),
);
it.each(['我已经连续两周练琴。', '我坚持了两个月写日记。'])('明确持续时间 %s', (text) => {
  expect(setup(pairs[2][1], text).readings.map((r) => r.id)).toEqual(['persist']);
});
it.each([
  '我已经连续两周没练琴。',
  '我已经连续三周都没有练琴。',
  '我连续五个月未能坚持。',
  '我连续八周没能跑步。',
  '我持续了三个月的失眠。',
])('缺席和状态不等于坚持 %s', (text) => {
  expect(setup(pairs[2][1], text).readings).toEqual([]);
});
it.each(['我在压力下完成了工作的一半。', '我在压力下完成了一小部分。', '我在压力下完成了。'])(
  '不能将部分完成当作完整任务 %s',
  (text) => {
    expect(setup(pairs[1][1], text).readings).toEqual([]);
  },
);

it.each([
  '我说错了，报告是团队做的。',
  '写错了，上面这件事没有发生。',
  '我并没有做这件事。',
  '并不是真的。',
  '以上是虚构的。',
  '这句话是错的。',
  '刚刚那句是假的。',
  '这其实是别人的经历。',
  '我撤回上面那句话。',
])('独立一行的更正也使旧摘录失效 %s', (correction) => {
  const e = { ...source, content: report + '。\n' + correction };
  expect(model([entry(pairs[0][1], 'claim'), e], graph).readings).toEqual([]);
  expect(computeOntologyEvidenceGate(object, edges, [e], [], now).isReadyForConfirmation).toBe(
    false,
  );
});
it('旧标题不能替代更改后的正文确认事实', () => {
  const updated = { ...source, title: report, content: '这份报告不是我完成的。' };
  expect(model([updated], graph).readings).toEqual([]);
  expect(
    resolveAvatarSourceEvidence(
      [{ source: 'entry', id: source.id, excerpt: report }],
      [updated],
      [],
      now,
    ),
  ).toEqual([]);
});
it.each(['如果：', '同事说：', '排练台词：'])('标题中的引语与假设适用于正文 %s', (title) => {
  const e = { ...source, title };
  expect(model([entry(pairs[0][1], 'claim'), e], graph).readings).toEqual([]);
});
it.each([
  [0, '我独立完成了这份报告的一小步。'],
  [1, '我在压力下完成了任务的三分之一。'],
  [1, '我在压力下完成了任务只是愿望。'],
  [2, '我坚持了两周就放弃了。'],
  [2, '我连续两周做噩梦。'],
  [2, '我连续两周练琴的计划落空了。'],
  [3, '我边做边学的想法从来没有付诸行动。'],
  [4, '同事找我帮忙，我拒绝了，最终还是接了。'],
  [4, '同事找我帮忙，我拒绝了，后来我改主意答应了。'],
] as const)('拒绝片面或矛盾的例外 %s %s', (i, text) => {
  const m = setup(pairs[i][1], text);
  expect(m.readings).toEqual([]);
  if (i === 4) expect(answerReading('我拒绝过吗？', m)).toEqual(insufficient);
});
