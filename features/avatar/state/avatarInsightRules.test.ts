import { describe, expect, it } from 'vitest';
import {
  buildAdaptiveFollowup,
  buildCompanionAcknowledgement,
  buildAvatarStructuredInsight,
  hasRecordableInformation,
  inferAvatarMoodTags,
  selectAvatarRecallMemories,
} from './avatarInsightRules';
import type { DiaryEntry } from '../../../types';

const entry = (overrides: Partial<DiaryEntry>): DiaryEntry => ({
  id: 'entry-1',
  title: '2026年7月6日13点45分',
  content: '今天客户没有认可我的项目方案，我很不开心，但也意识到准备还不够。',
  createdAt: Date.parse('2026-07-06T13:45:00+08:00'),
  updatedAt: Date.parse('2026-07-06T13:45:00+08:00'),
  tags: ['心情:难过', '事件:职业发展'],
  aiVisibility: 'allowed' as const,
  isLocked: false,
  ...overrides,
});

describe('avatarInsightRules', () => {
  it('detects whether avatar input carries recordable information', () => {
    expect(hasRecordableInformation('h l v y z y')).toBe(false);
    expect(hasRecordableInformation('随便几个字')).toBe(false);
    expect(hasRecordableInformation('今天工作项目推进完了，我感觉比较平静。')).toBe(true);
  });

  it('builds adaptive followups from the user answer', () => {
    expect(buildAdaptiveFollowup([{ content: '我很不开心' }], 0)).toContain('补充事实');
    expect(buildAdaptiveFollowup([{ content: '今天工作项目推进完了' }], 0)).toContain('感受');
    expect(buildAdaptiveFollowup([{ content: 'h l v y z y' }], 0)).toContain('时间');
  });

  it('treats negated happy as sadness instead of happiness', () => {
    expect(inferAvatarMoodTags('我今天不开心')).toEqual(['难过']);
    expect(buildCompanionAcknowledgement([{ content: '我今天不开心' }], 0)).toContain('感受：难过');
  });

  it('responds by extracting record points before continuing the conversation', () => {
    const reply = buildCompanionAcknowledgement(
      [{ content: '今天项目汇报被客户认可了，我很感动，也意识到提前演练很重要。' }],
      0,
    );

    expect(reply).toContain('已识别');
    expect(reply).toContain('项目汇报');
    expect(reply).toContain('感动');
    expect(reply).not.toContain('生成记录');
  });

  it('absorbs user corrections instead of repeating the same prompt', () => {
    const reply = buildCompanionAcknowledgement(
      [{ content: '今天项目汇报被客户认可了。' }, { content: '我都说了开心了' }],
      1,
    );

    expect(reply).toContain('开心');
    expect(reply).toContain('已更新');
  });

  it('recalls related past records from tags and keywords', () => {
    const memories = selectAvatarRecallMemories(
      [
        entry({ id: 'work-sad' }),
        entry({
          id: 'family-calm',
          content: '晚上和家人散步，我感觉很平静。',
          tags: ['心情:平静', '事件:家庭情感'],
          createdAt: Date.parse('2026-07-05T20:00:00+08:00'),
        }),
      ],
      '今天工作汇报又不开心',
    );

    expect(memories[0]?.id).toBe('work-sad');
    expect(memories[0]?.tags).toContain('难过');
  });

  it('mentions recalled memory without crowding the conversation', () => {
    const memories = selectAvatarRecallMemories([entry({ id: 'work-sad' })], '客户方案不开心');
    const reply = buildCompanionAcknowledgement(
      [{ content: '今天客户方案被否定，我不开心' }],
      0,
      memories,
    );

    expect(reply).toContain('找到过去');
    expect(reply).toContain('感受：难过');
  });

  it('anchors structured insight only to unique recalled entry ids', () => {
    const memory = selectAvatarRecallMemories([entry({ id: 'work-sad' })], '客户方案')[0]!;
    const anchored = buildAvatarStructuredInsight(
      [{ content: '今天客户方案又被否定' }],
      [memory, memory],
    );
    const conversationOnly = buildAvatarStructuredInsight([{ content: '今天有一场会议' }]);

    expect(anchored.evidenceEntryIds).toEqual(['work-sad']);
    expect(conversationOnly.evidenceEntryIds).toEqual([]);
  });
});
