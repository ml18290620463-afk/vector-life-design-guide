import { expect, it } from 'vitest';
import { buildAvatarEvidenceMetricReply, findAvatarEvidenceMetric } from './avatarEvidenceMetrics';
import { lookupAuthorizedEntries } from '../features/avatar/state/localEntryLookup';

const now = new Date(2026, 0, 1, 0, 5).getTime();
function row(id: string, content: string, createdAt = now - 1000) {
  return {
    id,
    content,
    createdAt,
    title: '',
    tags: [],
    isLocked: false,
    aiVisibility: 'allowed' as const,
  };
}
const question = (term: string) => '我今天' + term + '了几次？';
const metric = (term: string, text: string) =>
  findAvatarEvidenceMetric(question(term), [row('one', text)], now)!;

it.each([
  ['焦虑', '医生说今天不是焦虑发作，只是低血糖加没吃早饭。', 0],
  ['焦虑', '原以为会崩溃，结果全程完全没有感到丝毫焦虑。', 0],
  ['失眠', '听朋友倾诉他最近失眠很严重，我替他担心，自己昨晚倒是睡得很沉。', 0],
  ['焦虑', '和同事复盘完之后，我今天一直有点焦虑。', 1],
  ['焦虑', '我到底是不是真的在焦虑？还是只是拖延不想面对？', 0],
  ['头疼', '下午翻到一篇帖子问：频繁头疼要不要去拍片？', 0],
  ['头疼', '这个排期冲突太让人头疼了，明天得重新协调。', 0],
  ['压力', '晚上跑完接口压力测试，峰值延迟稳在80ms。', 0],
  ['头疼', '昨晚睡前看书看到眼睛发酸，倒是真挺让人头疼的一件事。', 0],
] as const)('counts personal assertions for %s in %s', (term, text, n) => {
  expect(metric(term, text).matches).toHaveLength(n);
});

it('excludes technical stress tests from a personal pressure question', () => {
  const records = [row('R8', '晚上跑完接口压力测试，峰值延迟稳在80ms。')];
  expect(findAvatarEvidenceMetric('我今天压力出现了几次？', records, now)?.matches).toEqual([]);
});

it('uses local calendar days across the new year and a rolling week', () => {
  const rows = [
    row('R10', '跨年前夜还是有点失眠。', now - 360000),
    row('R11', '刚过零点就已经失眠了。', now - 240000),
    row('R12', '上周平安夜有点失眠。', now - 7 * 86400000 - 360000),
  ];
  const ids = (when: string) =>
    findAvatarEvidenceMetric('我' + when + '失眠了几次？', rows, now)?.matches.map(
      (m) => m.entryId,
    );
  expect(ids('昨天')).toEqual(['R10']);
  expect(ids('今天')).toEqual(['R11']);
  expect(ids('最近')).toEqual(['R10', 'R11']);
});

it('drops revoked records and rejects labels contradicted by the text', () => {
  const entry = row('R13', '下午开会前突然头疼。');
  expect(findAvatarEvidenceMetric(question('头疼'), [entry], now)?.matches).toHaveLength(1);
  expect(
    findAvatarEvidenceMetric(
      question('头疼'),
      [
        { ...entry, aiVisibility: 'private' },
        { ...row('R21', '记录头疼。'), tags: ['头疼'], aiVisibility: 'private' },
        { ...row('R22', '今天其实完全没有头疼，标签点错了。'), tags: ['头疼'] },
      ],
      now,
    )?.matches,
  ).toEqual([]);
});

it('references the in-range supplement on an older record', () => {
  const entry = {
    ...row('R14', '今天去跑步了，状态不错。', now - 10 * 86400000),
    supplements: [{ id: 'R14-S1', createdAt: now, content: '补记：今天午休后头疼了二十分钟。' }],
  };
  expect(findAvatarEvidenceMetric('我近 7 天头疼了几次？', [entry], now)?.matches).toMatchObject([
    { entryId: 'R14', supplementId: 'R14-S1' },
  ]);
});

it('distinguishes a correction from recovery or unrelated remarks', () => {
  const count = (content: string, isEncrypted = false) =>
    findAvatarEvidenceMetric(
      question('焦虑'),
      [
        {
          ...row('R15', '感觉自己焦虑了。'),
          supplements: [{ id: 'R15-S1', content, createdAt: now, isEncrypted }],
        },
      ],
      now,
    )?.matches.length;
  expect(count('更正：回头看当时不是焦虑，只是太饿了。')).toBe(0);
  expect(count('更正：当时不是焦虑。今天下午我又焦虑了。')).toBe(1);
  expect(count('更正：当时不是焦虑引起的。')).toBe(1);
  expect(count('现在已经不焦虑了。')).toBe(1);
  expect(count('更正：朋友当时不是焦虑。')).toBe(1);
  expect(count('更正：当时不是焦虑。', true)).toBe(1);
});

it('counts records rather than repetitions and separates related expressions', () => {
  const result = findAvatarEvidenceMetric(
    question('头疼'),
    [
      row('R16', '早上头疼，中午又头疼，晚上睡觉前还是头疼，今天头疼了整整三次。'),
      row('R17', '傍晚吹风后有点头疼。'),
    ],
    now,
  )!;
  expect(result.matches.map((m) => m.entryId)).toEqual(['R16', 'R17']);
  expect(buildAvatarEvidenceMetricReply(result)).toContain('每条只计一次，不代表实际发生次数');
  const similar = [row('R18', '凌晨三点睡不着。'), row('R19', '昨晚一直难以入睡。')];
  expect(
    lookupAuthorizedEntries('失眠', similar, 'zh', now)
      .references.map((r) => r.entryId)
      .sort(),
  ).toEqual(['R18', 'R19']);
  const exact = findAvatarEvidenceMetric(
    question('失眠'),
    [...similar, row('R20', '今天确诊有点失眠。')],
    now,
  )!;
  expect(exact.matches.map((m) => m.entryId)).toEqual(['R20']);
  expect(exact.candidates.map((m) => m.entryId)).toEqual(['R18', 'R19']);
});
