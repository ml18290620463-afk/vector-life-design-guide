import { entryEvidenceInRange } from './aiEntryAccess';
import type { DiaryEntry } from '../types';
import { parseAvatarTimeRange, type AvatarTimeRange } from './avatarQueryPlan';

export interface AvatarEvidenceMetricMatch {
  entryId: string;
  reason: 'tag' | 'explicit_text' | 'candidate';
  context?: string;
  matchedTerms: string[];
  supplementId?: string;
}

export interface AvatarEvidenceMetric {
  term: string;
  range?: AvatarTimeRange;
  matches: AvatarEvidenceMetricMatch[];
  candidates: AvatarEvidenceMetricMatch[];
  asksContext: boolean;
  asksCause: boolean;
  asksAdvice: boolean;
  available: number;
}

/**
 * This intentionally recognises a small vocabulary only. A count is a claim
 * about the user's records, so related feelings must never be silently folded
 * into it by a model (for example, 焦虑 is not the same as 痛苦).
 */
const COUNTABLE_TERMS = ['痛苦', '焦虑', '委屈', '压力', '难过', '生气', '疲惫'] as const;

const GENERIC_NON_EVENT_TERMS = new Set([
  '日记',
  '记录',
  '笔记',
  '文章',
  '内容',
  '事情',
  '东西',
  '次',
  '回',
  '条',
  '篇',
  '个',
]);

const countQuestion = (question: string) =>
  /(多少|几)(次|回|个)?|统计|一共|总共|次数|频率/.test(question);

const isPlainEntryCountQuestion = (question: string) =>
  /(多少|几)(篇|条|个)?(日记|记录)|写了(多少|几)(篇|条)?(日记|记录)|(?:日记|记录).*(多少|几)(篇|条|个)?/.test(
    question,
  );

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const extractDynamicCountTerm = (question: string): string | undefined => {
  if (isPlainEntryCountQuestion(question)) return undefined;
  const primaryClause =
    question
      .split(/[，,。！？!?；;\n]/)
      .find((part) => /(多少|几)(次|回|个)|次数|频率/.test(part)) ?? question;
  const cleaned = primaryClause
    .replace(/\d{4}\s*年\s*(?:至|到|-|和|与|、)\s*\d{4}\s*年/g, ' ')
    .replace(/\d{4}\s*年\s*\d{1,2}\s*月(?:\s*(?:至|到|-)\s*\d{1,2}\s*月|\s*\d{1,2}\s*日)?/g, ' ')
    .replace(/\d{4}\s*年/g, ' ')
    .replace(
      /(?:过去|最近|近)\s*(?:半年|(?:\d{1,3}|[一二两三四五六七八九]?十[一二三四五六七八九]?|[一二两三四五六七八九])\s*(?:年|个?月|个?星期|周|天))/g,
      ' ',
    )
    .replace(/^(?:请问)?我?(?:今天|昨天|前天)/, '')
    .replace(/今年|去年|本月|这个月|上月|上个月|本周|这周|这个星期|上周|上星期/g, ' ')
    .replace(
      /帮我分析一下|请分析一下|分析一下|帮我分析|请问|请|麻烦|你能不能|能不能|能否|可以|可不可以|帮我|给我|帮忙|统计一下|统计|查一下|查询|数一下|算一下|计算|一共|总共|大概|大约|一下/g,
      ' ',
    )
    .replace(/(?:的)?(?:次数|频率)|(?:了|过)?(?:多少|几)(?:次|回|个)|(?:了|过)?(?:吗|呢)/g, ' ')
    .replace(/(?:我|自己)(?:的)?/g, ' ')
    .replace(
      /^(?:\s*(?:在|里|中|内|期间|关于|提到|提及|写到|记录过|记录了|记录|出现过|出现|发生过|发生|有过|有|的))+/g,
      '',
    )
    .replace(/(?:的|了|过|\s)+$/g, '')
    .replace(/\s+/g, '');
  if (!cleaned || cleaned.length > 12 || GENERIC_NON_EVENT_TERMS.has(cleaned)) return undefined;
  if (/(为什么|为何|怎么|如何|建议|分析|总结)/.test(cleaned)) return undefined;
  return cleaned;
};

const alternatives: Record<string, string[]> = {
  头疼: ['头痛', '太阳穴抽痛', '太阳穴疼', '脑袋疼'],
  头痛: ['头疼', '太阳穴抽痛', '太阳穴疼', '脑袋疼'],
  失眠: ['睡不着', '难以入睡', '辗转难眠'],
  疲惫: ['精疲力尽', '筋疲力尽'],
};
export const relatedEntryTerms = (term: string): readonly string[] =>
  Object.hasOwn(alternatives, term) ? alternatives[term] : [];

const requestedTerm = (question: string) => {
  const clause = question.split(/[。！？!?；;\n]/).find((part) => countQuestion(part)) ?? question;
  return (
    [...COUNTABLE_TERMS, ...Object.keys(alternatives)].find((term) => clause.includes(term)) ??
    extractDynamicCountTerm(question)
  );
};

const otherPerson =
  /他|她|朋友|同事|别人|对方|妈妈|爸爸|母亲|父亲|家人|孩子|同学|室友|妹妹|弟弟|哥哥|姐姐|老师|爱人|伴侣|妻子|丈夫|女儿|儿子/;
const negated =
  /(?:不|没|无|并非|没有|毫无|不再|从未|否认)(?:是|出现|感到|觉得|感觉|那么|很|太|任何|什么|过|了|再|有|怎么|明显的|特别|非常|真的|一点|丝毫)*$/;

// Return the prefix of the actual assertion, not the first mention in the entry.
function assertionPrefix(text: string, term: string): string | undefined {
  const prose = text.replace(/[“「『"][^”」』"\n]*[”」』"]|《[^》\n]*》/g, ' ');
  const matcher = new RegExp(escapeRegExp(term), 'g');
  for (const sentence of prose.split(/(?<=[。！？!?；;\n])/)) {
    const compact = sentence.replace(/\s+/g, '');
    if (/[?？]$|如果|假如|假设|要是|可能会|担心会|希望不会/.test(compact)) continue;
    for (const hit of compact.matchAll(matcher)) {
      const prefix = compact.slice(0, hit.index);
      const clause = prefix.slice(Math.max(prefix.lastIndexOf('，'), prefix.lastIndexOf(',')) + 1);
      // An ambiguous continuation inherits an earlier third-person subject.
      if (
        otherPerson.test(clause) ||
        (otherPerson.test(prefix) && !/^(?:但|而|可是|不过)?我(?!的|们)/.test(clause))
      )
        continue;
      if (negated.test(clause.slice(-24))) continue;
      const suffix = compact.slice(hit.index! + term.length);
      if (/^(?:吗|么|与否)/.test(suffix) || /是否|到底有没有/.test(clause)) continue;
      if (term === '压力' && /^(?:测试|传感器|表|计)/.test(suffix)) continue;
      if ((term === '头疼' || term === '头痛') && /(?:令|让)人(?:很|十分|非常|真)?$/.test(clause))
        continue;
      return prefix;
    }
  }
  return undefined;
}

export const findAvatarEvidenceMetric = (
  question: string,
  entries: DiaryEntry[],
  now = Date.now(),
): AvatarEvidenceMetric | null => {
  if (!countQuestion(question)) return null;
  // Preserve explicitly dated questions. A bare 最近 uses a visible seven-day window.
  if (!parseAvatarTimeRange(question, now))
    question = question.replace(
      /^((?:请问)?我?)最近(?![零一二两三四五六七八九十\d]|半年)/,
      '$1近7天',
    );
  const term = requestedTerm(question);
  if (!term) return null;
  const range = parseAvatarTimeRange(question, now);
  const uniqueEntries = [...new Map(entries.map((entry) => [entry.id, entry])).values()];
  // Only an explicit retrospective correction can supersede an earlier assertion.
  // Recovery ("现在不焦虑了") or denial of a cause ("不是焦虑引起的") is not a correction.
  const correction = new RegExp(
    '^(?:更正|纠正|修正)[:：](?:回头看|仔细想想|其实)?(?:我)?(?:当时|那时|之前|那天)?(?:我)?(?:并不是|不是|并没有|没有|并非)(?:感到|出现|觉得)?' +
      escapeRegExp(term) +
      '(?:了)?(?:[，,。；;！!]|$)',
  );
  const candidates: AvatarEvidenceMetricMatch[] = [];
  let available = 0;
  const matches = uniqueEntries.flatMap((original): AvatarEvidenceMetricMatch[] => {
    const entry = entryEvidenceInRange(original, now, range);
    if (!entry) return [];
    available++;
    const supplements = entry.supplements ?? [];
    // Retain independent supplements, including a new event after the correction.
    const includeOriginal = !supplements.some(
      (note) =>
        note.createdAt >= entry.createdAt && correction.test(note.content.replace(/\s+/g, '')),
    );
    const tagged =
      includeOriginal &&
      (entry.tags ?? []).some(
        (tag) =>
          tag.trim() === term ||
          (tag.trim().split(/[:：]/).length === 2 && tag.trim().split(/[:：]/)[1].trim() === term),
      );
    const fields = [
      ...(includeOriginal
        ? [{ content: [entry.title, entry.content, entry.reflection].join('\n'), id: undefined }]
        : []),
      ...supplements,
    ];
    const locate = (word: string) => {
      for (const field of fields) {
        if (!field.content.includes(word)) continue;
        const before = assertionPrefix(field.content, word);
        if (before !== undefined) return { before, supplementId: field.id };
      }
    };
    const hit = locate(term);
    const before = hit?.before;
    const inText = !!hit;
    if (tagged || inText) {
      // Contradictory prose takes priority over a label. Never infer causality.
      if (!inText && fields.some((field) => field.content.includes(term))) return [];
      const context = before?.match(
        /.{1,45}(?:之后|以前|以后|刚刚|时|前|后)[，, ]?(?:我|又|开始|觉得|突然|感到|有点)*$/,
      )?.[0];
      return [
        {
          entryId: entry.id,
          reason: inText ? 'explicit_text' : 'tag',
          matchedTerms: [term],
          ...(hit?.supplementId ? { supplementId: hit.supplementId } : {}),
          ...(context ? { context } : {}),
        },
      ];
    }
    for (const word of relatedEntryTerms(term)) {
      const related = locate(word);
      if (!related) continue;
      candidates.push({
        entryId: entry.id,
        reason: 'candidate',
        matchedTerms: [word],
        ...(related.supplementId ? { supplementId: related.supplementId } : {}),
      });
      break;
    }
    return [];
  });
  return {
    term,
    range,
    matches,
    candidates,
    available,
    asksContext: /(之前|此前|当时|前后|背景|发生了什么|哪些事|什么情况)/.test(question),
    asksCause: /(为什[么麽]|为何|原因|诱因|导致|怎么回事)/.test(question),
    asksAdvice: /(建议|怎么办|怎么做|如何改善)/.test(question),
  };
};

export const buildAvatarEvidenceMetricReply = (metric: AvatarEvidenceMetric) => {
  const scope = metric.range?.label ?? '全部时间';
  const total = metric.matches.length;
  const explicit = metric.matches.filter((m) => m.reason === 'explicit_text').length;
  const tag = total - explicit;
  const lines = [
    metric.available
      ? scope +
        '，有 ' +
        total +
        ' 条已授权记录提到“' +
        metric.term +
        '”。原文 ' +
        explicit +
        ' 条，仅标签 ' +
        tag +
        ' 条。每条只计一次，不代表实际发生次数。'
      : scope + '，没有可供核对的已授权记录，无法统计实际发生次数。',
  ];
  if (metric.candidates.length) {
    const words = [...new Set(metric.candidates.flatMap((m) => m.matchedTerms))];
    lines.push(
      '另有 ' +
        metric.candidates.length +
        ' 条相近表达（' +
        words.join('、') +
        '），未计入，可在出处中核对。',
    );
  }
  if (metric.asksContext || metric.asksCause) {
    const contexts = metric.matches.flatMap((m) => (m.context ? [m.context] : []));
    if (contexts.length)
      lines.push(
        '原文提到的背景有' +
          contexts
            .slice(0, 3)
            .map((c) => '“' + c + '”')
            .join('、') +
          '。',
      );
    if (metric.asksContext && (!total || total > contexts.length))
      lines.push(
        contexts.length
          ? '其余记录没有写清之前发生的事。'
          : '没有足够的原文说明每次之前发生了什么。',
      );
    if (metric.asksCause) lines.push('这些记录不足以判断原因。');
  }
  return lines.join('\n');
};
