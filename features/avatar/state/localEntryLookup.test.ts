import { describe, expect, it } from 'vitest';
import type { DiaryEntry } from '../../../types';
import { lookupAuthorizedEntries } from './localEntryLookup';

const now = new Date(2026, 11, 20, 12).getTime();
const entry = (patch: Partial<DiaryEntry> = {}): DiaryEntry => ({
  id: 'a',
  title: '原记录',
  content: '桥边的白鹭在雾中起飞。',
  tags: ['观察'],
  createdAt: now - 1,
  isLocked: false,
  aiVisibility: 'allowed',
  ...patch,
});

describe('local avatar lookup', () => {
  it('quotes the matching text or supplement, including multilingual and multiword queries', () => {
    const entries = [
      entry({ supplements: [{ id: 's', content: 'A white egret by the river.', createdAt: now }] }),
    ];
    const chinese = lookupAuthorizedEntries('帮我查找白鹭的记录？', entries, 'zh', now);
    expect(chinese.text).toContain('桥边的白鹭');
    expect(chinese.references[0]?.entryId).toBe('a');
    const result = lookupAuthorizedEntries('Find EGRET river', entries, 'en', now);
    expect(result.text).toContain('white egret');
    expect(result.references[0]?.reason).toBe('Matching supplement');
    expect(lookupAuthorizedEntries('观察 白鹭', entries, 'zh', now).references).toHaveLength(1);
  });

  it('keeps private, unready and sample data out of snippets, matches and counts', () => {
    const entries = [
      entry({ aiVisibility: 'private' }),
      entry({ aiVisibility: undefined }),
      entry({ isSample: true }),
      entry({ isLocked: true }),
      entry({ isEncrypted: true }),
      entry({ unlockAt: now + 1 }),
      entry({ createdAt: now + 1 }),
      entry({
        content: '山林',
        supplements: [
          { id: 's1', content: '白鹭', createdAt: now + 10 },
          { id: 's2', content: '白鹭', createdAt: now, isEncrypted: true },
        ],
      }),
    ];
    const empty = lookupAuthorizedEntries('白鹭', [], 'zh', now);
    expect(lookupAuthorizedEntries('白鹭', entries, 'zh', now)).toEqual(empty);
    expect(empty.text).not.toContain('白鹭');
    const visible = entry({ id: 'b', content: '白鹭' });
    expect(lookupAuthorizedEntries('白鹭', [...entries, visible], 'zh', now)).toEqual(
      lookupAuthorizedEntries('白鹭', [visible], 'zh', now),
    );
  });

  it('never treats an associated topic or an empty term as a quotation', () => {
    for (const query of ['', '  ', '搜索', '焦虑', 'find missing', '白鹭 项目']) {
      expect(
        lookupAuthorizedEntries(query, [entry({ content: '白鹭让我平静。' })], 'zh', now)
          .references,
      ).toEqual([]);
    }
  });

  it('labels a tag, a title or a later addition without attributing it to the original prose', () => {
    const rows = [
      entry({
        title: '冬天的鸟',
        supplements: [{ id: 's', createdAt: now, content: '塔顶有光。' }],
      }),
    ];
    expect(lookupAuthorizedEntries('观察', rows, 'zh', now).text).toContain('标签 · 观察');
    expect(lookupAuthorizedEntries('冬天', rows, 'zh', now).text).toContain('标题 · 「冬天的鸟」');
    expect(lookupAuthorizedEntries('塔顶', rows, 'en', now).text).toContain(
      'Supplement · “塔顶有光。”',
    );
    expect(lookupAuthorizedEntries('2026年12月的白鹭', rows, 'zh', now).references).toHaveLength(1);
    expect(lookupAuthorizedEntries('近三天的白鹭', rows, 'zh', now).references).toHaveLength(1);
    expect(lookupAuthorizedEntries('2025年的白鹭', rows, 'zh', now).references).toHaveLength(0);
    expect(
      lookupAuthorizedEntries('告别去年', [entry({ content: '告别去年' })], 'zh', now).references,
    ).toHaveLength(1);
  });

  it('honors the requested period and limits citations without reordering the diary', () => {
    const entries = Array.from({ length: 6 }, (_, i) =>
      entry({ id: String(i), createdAt: now - (i === 0 ? 12 * 86400000 : i) }),
    ).reverse();
    const result = lookupAuthorizedEntries('本周的白鹭', entries, 'zh', now);
    expect(result.text).toContain('找到 5 条');
    expect(result.references.map((r) => r.entryId)).toEqual(['1', '2', '3']);
    expect(entries[0]?.id).toBe('5');
  });
});
