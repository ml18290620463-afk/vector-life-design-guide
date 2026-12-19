import { canAIReadEntry } from '../../../services/aiEntryAccess';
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
    .replace(/的(?:日记|记录)$/, '')
    .trim();
  // Only consume an explicit prefix. A phrase such as “告别去年” is a
  // literal search, not a filter on when the original entry was written.
  const prefix = query.match(
    /^(?:这周|本周|这个星期|上周|上星期|本月|上月|这个月|上个月|今年|去年|\d{4}年(?:\d{1,2}月(?:\d{1,2}日)?)?|(?:过去|最近|近)\s*(?:半年|[零一二两三四五六七八九十\d]+\s*(?:年|个?月|个?星期|周|天)))/,
  )?.[0];
  const range = prefix && parseAvatarTimeRange(prefix, now);
  const term = prefix && range ? query.slice(prefix.length).replace(/^\s*的?\s*/, '') : query;
  const candidates = entries
    .filter(
      (entry) =>
        canAIReadEntry(entry, now) &&
        entry.createdAt <= now &&
        (!range || (entry.createdAt >= range.start && entry.createdAt < range.end)),
    )
    .map((entry) => ({
      ...entry,
      title: ['Legacy Record', 'Trace Record', '原记录'].includes(entry.title) ? '' : entry.title,
      nowMaterials: undefined,
      supplements: entry.supplements?.filter((item) => !item.isEncrypted && item.createdAt <= now),
    }));
  const results = term
    ? searchPastEntriesWithMatchKind(candidates, term).filter(({ match }) => match === 'exact')
    : [];
  const lines: string[] = [];
  const references = results.slice(0, 3).map(({ entry }) => {
    const hit = getPastSearchMatch(entry, term);
    const excerpt = (hit?.excerpt ?? entry.content.slice(0, 110)).replace(/\s+/g, ' ').trim();
    const date = new Date(entry.createdAt).toLocaleDateString(en ? 'en-US' : 'zh-CN');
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
    lines.push(
      [date, source.label, hit?.source === '标签' ? excerpt : quote].filter(Boolean).join(' · '),
    );
    return {
      entryId: entry.id,
      title: entry.title || (en ? 'Original entry' : '原记录'),
      date: entry.createdAt,
      excerpt,
      reason: source.reason,
    };
  });
  if (!references.length)
    return {
      text: en
        ? 'No matching authorized entries. Try another keyword.'
        : '已授权记录中没有匹配项。试试其他关键词。',
      references,
    };
  if (results.length > references.length) {
    lines.unshift(
      en
        ? 'Showing 3 of ' + results.length + ' matches.'
        : '找到 ' + results.length + ' 条，显示前 3 条。',
    );
  }
  return { text: lines.join('\n\n'), references };
}
