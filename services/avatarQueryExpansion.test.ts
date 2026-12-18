import { describe, expect, it } from 'vitest';
import type { DiaryEntry } from '../types';
import {
  expandQueryTermsLocally,
  findExpandedRecallEntryIds,
  parseExpandedRecallTerms,
} from './avatarQueryExpansion';

const makeEntry = (
  id: string,
  content: string,
  overrides: Partial<DiaryEntry> = {},
): DiaryEntry => ({
  id,
  title: '',
  content,
  tags: [],
  createdAt: 1_700_000_000_000,
  aiVisibility: 'allowed',
  isLocked: false,
  ...overrides,
});

describe('avatarQueryExpansion', () => {
  it('expands everyday Chinese mood and life expressions locally with 0 tokens', () => {
    const terms = expandQueryTermsLocally('最近为什么总是提不起劲？');
    expect(terms).toContain('疲惫');
    expect(terms).toContain('瘫在沙发');
    expect(terms).toContain('没动力');
  });

  it('finds semantically related accessible entries via local synonyms and LLM-expanded terms', () => {
    const sofa = makeEntry('sofa', '下班回家瘫在沙发上刷手机，什么也不想动。', {
      createdAt: 2_000,
    });
    const privateEntry = makeEntry('private', '下班瘫在沙发上很累', {
      aiVisibility: 'private',
      createdAt: 3_000,
    });
    const unrelated = makeEntry('other', '今天去公园拍了夕阳。', { createdAt: 4_000 });

    const localIds = findExpandedRecallEntryIds('我最近为什么总提不起劲？', [
      sofa,
      privateEntry,
      unrelated,
    ]);
    expect(localIds).toEqual(['sofa']);

    const llmEntry = makeEntry('meeting', '周会时被临时加需求，整个人僵住了。', {
      createdAt: 5_000,
    });
    const llmIds = findExpandedRecallEntryIds(
      '我在职场里什么时候最容易失去掌控感？',
      [llmEntry, unrelated],
      ['临时加需求', '僵住', '被打乱节奏'],
    );
    expect(llmIds).toEqual(['meeting']);
  });

  it('sanitizes LLM JSON output safely and caps to 8 short terms', () => {
    const parsed = parseExpandedRecallTerms(
      '```json\n{"terms": [" 疲惫 ", "不想动", "疲惫", "为什么", "", "a-very-long-sentence-that-exceeds-sixteen-chars", "熬夜", "心累", "没劲", "卡住", "刷手机", "拖延", "多余词", "第十个"]}\n```',
    );
    expect(parsed).toEqual(['疲惫', '不想动', '熬夜', '心累', '没劲', '卡住', '刷手机', '拖延']);
    expect(parseExpandedRecallTerms('not json')).toEqual([]);
  });
});
