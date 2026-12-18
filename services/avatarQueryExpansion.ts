import type { DiaryEntry } from '../types';
import { canAIReadEntry } from './aiEntryAccess';

/**
 * High-frequency everyday Chinese & English synonym clusters for 0-token instant
 * local recall before optional LLM query expansion.
 */
const LOCAL_SYNONYM_GROUPS: readonly (readonly string[])[] = [
  ['头疼', '头痛', '偏头痛', '偏头疼', '脑袋疼', 'headache', 'migraine'],
  ['失眠', '睡不着', '熬夜', '半夜醒', '早醒', '入睡困难', 'insomnia'],
  [
    '提不起劲',
    '疲惫',
    '没动力',
    '不想动',
    '瘫着',
    '瘫在沙发',
    '倦怠',
    '乏力',
    '累',
    'burnout',
    'exhausted',
  ],
  ['焦虑', '紧张', '不安', '心慌', '担心', '慌', 'anxiety', 'anxious'],
  ['难过', '低落', '郁闷', '委屈', '想哭', '沮丧', '心情差', 'sad'],
  ['生气', '烦躁', '火大', '愤怒', '气死', '崩溃', '抓狂', 'angry'],
  ['运动', '跑步', '锻炼', '健身', '散步', '游泳', '瑜伽', 'run', 'workout'],
  ['加班', '工作太晚', '通宵', '赶工', '赶进度', 'overtime'],
  ['吵架', '争执', '冲突', '冷战', '翻脸', '闹矛盾', 'argument'],
  ['拖延', '不想开始', '磨蹭', '推迟', '下不去手', 'procrastinate'],
  ['专注', '效率', '走神', '分心', '注意力', 'focus'],
  ['孤独', '寂寞', '一个人', '没人说话', '空虚', 'lonely'],
];

const STOP_SEGMENTS = new Set([
  '为什么',
  '怎么',
  '如何',
  '最近',
  '过去',
  '今年',
  '去年',
  '上个月',
  '这个月',
  '时候',
  '感觉',
  '觉得',
  '总是',
  '一直',
  '有没有',
  '帮我',
  '分析',
  '建议',
  '原因',
  '一下',
  '什么',
  '记录',
  '日记',
]);

export function expandQueryTermsLocally(question: string): string[] {
  const normalized = question.trim().toLowerCase();
  if (!normalized) return [];
  const terms = new Set<string>();
  for (const group of LOCAL_SYNONYM_GROUPS) {
    if (group.some((item) => normalized.includes(item.toLowerCase()))) {
      for (const item of group) terms.add(item);
    }
  }
  const asciiWords = normalized.match(/[a-z]{3,20}/g) ?? [];
  for (const word of asciiWords) terms.add(word);
  return [...terms];
}

export function parseExpandedRecallTerms(raw: string): string[] {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');
  try {
    const parsed = JSON.parse(cleaned) as { terms?: unknown };
    if (!Array.isArray(parsed.terms)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of parsed.terms) {
      if (typeof item !== 'string') continue;
      const term = item.trim();
      if (!term || term.length > 16 || STOP_SEGMENTS.has(term)) continue;
      const key = term.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(term);
      if (out.length >= 8) break;
    }
    return out;
  } catch {
    return [];
  }
}

export function findExpandedRecallEntryIds(
  question: string,
  entries: DiaryEntry[],
  extraTerms: string[] = [],
  limit = 3,
  now = Date.now(),
): string[] {
  const localTerms = expandQueryTermsLocally(question);
  const combined = Array.from(
    new Map(
      [...localTerms, ...extraTerms]
        .map((term) => term.trim())
        .filter((term) => term.length >= 2 && term.length <= 16 && !STOP_SEGMENTS.has(term))
        .map((term) => [term.toLowerCase(), term] as const),
    ).values(),
  );
  if (!combined.length) return [];

  const scored: { id: string; score: number; createdAt: number }[] = [];
  for (const entry of entries) {
    if (!canAIReadEntry(entry, now)) continue;
    const tagText = (entry.tags ?? []).join(' ').toLowerCase();
    const bodyText = [
      entry.title,
      entry.content,
      entry.reflection,
      ...(entry.supplements ?? []).map((s) => s.content),
    ]
      .filter(Boolean)
      .join('\n')
      .toLowerCase();
    if (!bodyText && !tagText) continue;

    let score = 0;
    for (const term of combined) {
      const lower = term.toLowerCase();
      if (tagText.includes(lower)) score += 3;
      if (bodyText.includes(lower)) score += 2;
    }
    if (score > 0) scored.push({ id: entry.id, score, createdAt: entry.createdAt });
  }

  return scored
    .sort((a, b) => b.score - a.score || b.createdAt - a.createdAt)
    .slice(0, limit)
    .map((item) => item.id);
}
