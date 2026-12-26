import { relatedEntryTerms } from '../../../services/avatarEvidenceMetrics';
import { entryEvidenceInRange } from '../../../services/aiEntryAccess';
import { parseAvatarTimeRange } from '../../../services/avatarQueryPlan';
import type { DiaryEntry, Language } from '../../../types';
import type { ChatMessageSourceReference } from '../../../types/avatarChat';
import { getPastSearchMatch, searchPastEntriesWithMatchKind } from '../../mobile/pastSearch';

/** A local lookup is a list of quotations, never a generated interpretation.
 * Filter before matching so hidden material cannot affect ordering or counts. */
export function lookupAuthorizedEntries(
  input: string,
  entries: DiaryEntry[],
  language: Language,
  now = Date.now(),
): { text: string; references: ChatMessageSourceReference[] } {
  const en = language === 'en';
  const query = input
    .trim()
    .replace(/[?？]+$/, '')
    .trim()
    .replace(/^(?:请)?(?:帮我)?(?:查找|找一下|搜索|查一下|找找|搜一下)(?:关于)?\s*/, '')
    .replace(/^(?:search(?: for)?|find|look up)\s+/i, '')
    .replace(
      /^(?:我)?(?:什么时候|何时)(?:曾经)?(?:写过|提到过|提过|记录过|写到过|提到)(?:关于)?/,
      '',
    )
    .replace(/^我(?=今天|昨天|前天|最近|上周|这周|本周|本月|上个月|去年|今年)/, '')
    .replace(/^(?:关于)(.+)的(?:日记|记录)$/, '$1')
    .replace(/的(?:日记|记录)$/, '')
    .replace(/^when did i (?:write about|mention|record)\s+/i, '')
    .trim();
  // Only consume an explicit prefix. A phrase such as “告别去年” is a
  // literal search, not a filter on when the original entry was written.
  const prefix = query.match(
    /^(?:今天|昨天|前天|这周|本周|这个星期|上周|上星期|本月|上月|这个月|上个月|今年|去年|\d{4}年(?:\d{1,2}月(?:\d{1,2}日)?)?|(?:过去|最近|近)\s*(?:半年|[零一二两三四五六七八九十\d]+\s*(?:年|个?月|个?星期|周|天)))/,
  )?.[0];
  const recent = !prefix && query.startsWith('最近') && query.length > 2;
  const range = parseAvatarTimeRange(recent ? '近7天' : prefix || '', now);
  const term = range
    ? query
        .slice(prefix?.length ?? 2)
        .replace(/^\s*的?(?:写过|提到过|提过|记录过|提到|关于)?\s*/, '')
    : query;
  const candidates = entries
    .map((entry) => entryEvidenceInRange(entry, now, range))
    .filter((entry) => entry !== null)
    .map((entry) => ({
      ...entry,
      title: ['Legacy Record', 'Trace Record', '原记录'].includes(entry.title) ? '' : entry.title,
      nowMaterials: undefined,
    }));
  const exactMatches = (word: string) =>
    searchPastEntriesWithMatchKind(candidates, word)
      .filter(({ match }) => match === 'exact')
      .map(({ entry }) => ({ entry, word }));
  const results = term ? exactMatches(term) : [];
  const related: string[] = [];
  if (!results.length) {
    const seen = new Set<string>();
    for (const alternative of relatedEntryTerms(term)) {
      const hits = exactMatches(alternative);
      if (hits.length) related.push(alternative);
      for (const hit of hits) {
        if (seen.has(hit.entry.id)) continue;
        seen.add(hit.entry.id);
        results.push(hit);
      }
    }
    results.sort((a, b) => b.entry.createdAt - a.entry.createdAt);
  }
  const lines: string[] = [];
  const references = results.map(({ entry, word }, index) => {
    const hit = getPastSearchMatch(entry, word);
    const excerpt = (hit?.excerpt ?? entry.content.slice(0, 110)).replace(/\s+/g, ' ').trim();
    const timestamp =
      hit?.target === 'supplement'
        ? (entry.supplements?.find((s) => s.id === hit.id)?.createdAt ?? entry.createdAt)
        : entry.createdAt;
    const date = new Date(timestamp).toLocaleDateString(en ? 'en-US' : 'zh-CN');
    const source =
      hit?.source === '标签'
        ? { label: en ? 'Tag' : '标签', reason: en ? 'Matching tag' : '标签中找到' }
        : hit?.source === '标题'
          ? { label: en ? 'Title' : '标题', reason: en ? 'Matching title' : '标题中找到' }
          : hit?.target === 'supplement'
            ? {
                label: en ? 'Supplement' : '补充',
                reason: en ? 'Matching supplement' : '补充中找到',
              }
            : { label: '', reason: en ? 'Matching entry' : '记录中找到' };
    const quote = en ? '“' + excerpt + '”' : '「' + excerpt + '」';
    if (index < 3)
      lines.push(
        [date, source.label, hit?.source === '标签' ? excerpt : quote].filter(Boolean).join(' · '),
      );
    return {
      entryId: entry.id,
      title: entry.title || (en ? 'Original entry' : '原记录'),
      date: timestamp,
      excerpt,
      reason: source.reason,
    };
  });
  const period = recent ? (en ? 'Last 7 days · ' : '近 7 天 · ') : '';
  if (!references.length)
    return {
      text:
        period +
        (en
          ? 'No matching authorized entries. Try another keyword.'
          : '已授权记录中没有匹配项。试试其他关键词。'),
      references,
    };
  if (results.length > 3) {
    lines.unshift(
      en
        ? 'Showing 3 of ' + results.length + ' matches.'
        : '找到 ' + results.length + ' 条，显示前 3 条。',
    );
  }
  const matchedTerm = related.join(en ? '”, “' : '」「');
  if (related.length)
    lines.unshift(en ? `Related wording: “${matchedTerm}”` : `相近表达「${matchedTerm}」`);
  return { text: period + lines.join('\n\n'), references };
}
