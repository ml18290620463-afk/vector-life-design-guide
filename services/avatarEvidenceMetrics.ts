import type { DiaryEntry } from '../types';
import {
  isAccessibleDiaryEntry,
  parseAvatarTimeRange,
  type AvatarTimeRange,
} from './avatarQueryPlan';

export interface AvatarEvidenceMetricMatch {
  entryId: string;
  reason: 'tag' | 'explicit_text';
  matchedTerms: string[];
}

export interface AvatarEvidenceMetric {
  term: string;
  range?: AvatarTimeRange;
  matches: AvatarEvidenceMetricMatch[];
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
  const primaryClause = question.split(/[，,。！？!?；;\n]/)[0] ?? question;
  const cleaned = primaryClause
    .replace(/\d{4}\s*年\s*(?:至|到|-|和|与|、)\s*\d{4}\s*年/g, ' ')
    .replace(/\d{4}\s*年\s*\d{1,2}\s*月(?:\s*(?:至|到|-)\s*\d{1,2}\s*月|\s*\d{1,2}\s*日)?/g, ' ')
    .replace(/\d{4}\s*年/g, ' ')
    .replace(
      /(?:过去|最近|近)\s*(?:半年|(?:\d{1,3}|[一二两三四五六七八九]?十[一二三四五六七八九]?|[一二两三四五六七八九])\s*(?:年|个?月|个?星期|周|天))/g,
      ' ',
    )
    .replace(/今年|去年|本月|这个月|上月|上个月|本周|这周|这个星期|上周|上星期/g, ' ')
    .replace(
      /请问|请|麻烦|你能不能|能不能|能否|可以|可不可以|帮我|给我|帮忙|统计一下|统计|查一下|查询|数一下|算一下|计算|一共|总共|大概|大约|一下/g,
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

const requestedTerm = (question: string) =>
  COUNTABLE_TERMS.find((term) => question.includes(term)) ?? extractDynamicCountTerm(question);

const explicitTextMatch = (text: string, term: string) => {
  // A conservative lexical count, not a semantic count of real-world events.
  const unquoted = text.replace(/[“「『"][^”」』"]*[”」』"]/g, '');
  const matcher = new RegExp(escapeRegExp(term), 'g');
  return unquoted.split(/[。！？!?；;\n]/).some((sentence) => {
    const compact = sentence.replace(/\s+/g, '');
    if (/(如果|假如|假设|要是|可能会|担心会|希望不会)/.test(compact)) return false;
    if (/(他说|她说|朋友|同事|别人|他人|对方|妈妈|爸爸|母亲|父亲)/.test(compact)) return false;
    return [...compact.matchAll(matcher)].some((hit) => {
      const prefix = compact.slice(Math.max(0, hit.index! - 10), hit.index);
      return !/(?:不|没|无|并非|没有|毫无|不再|从未)(?:感到|觉得|感觉|那么|很|太|任何|什么|过|了)*$/.test(
        prefix,
      );
    });
  });
};

export const findAvatarEvidenceMetric = (
  question: string,
  entries: DiaryEntry[],
  now = Date.now(),
): AvatarEvidenceMetric | null => {
  if (!countQuestion(question)) return null;
  const term = requestedTerm(question);
  if (!term) return null;
  const range = parseAvatarTimeRange(question, now);
  const uniqueEntries = [...new Map(entries.map((entry) => [entry.id, entry])).values()];
  const matches = uniqueEntries.flatMap((entry): AvatarEvidenceMetricMatch[] => {
    if (!isAccessibleDiaryEntry(entry, now)) return [];
    if (range && (entry.createdAt < range.start || entry.createdAt >= range.end)) return [];
    const tagged = (entry.tags ?? []).some(
      (tag) =>
        tag.trim() === term ||
        (tag.trim().split(/[:：]/).length === 2 && tag.trim().split(/[:：]/)[1].trim() === term),
    );
    const text = [
      entry.title,
      entry.content,
      entry.reflection,
      ...(entry.supplements ?? [])
        .filter(
          (s) =>
            s.createdAt <= now &&
            (!range || (s.createdAt >= range.start && s.createdAt < range.end)),
        )
        .map((s) => s.content),
    ].join('\n');
    const inText = explicitTextMatch(text, term);
    if (!tagged && !inText) return [];
    return [{ entryId: entry.id, reason: tagged ? 'tag' : 'explicit_text', matchedTerms: [term] }];
  });
  return { term, range, matches };
};

export const buildAvatarEvidenceMetricReply = (metric: AvatarEvidenceMetric) => {
  const scope = metric.range?.label ?? '目前可访问的记录中';
  const count = metric.matches.length;
  return `在${scope}，按记录时间筛选，标签或原文明确表达“${metric.term}”的记录有 ${count} 条。同一条记录只计一次；这是保守的记录匹配数，不代表实际发生次数，含糊表达可能未计入。`;
};
