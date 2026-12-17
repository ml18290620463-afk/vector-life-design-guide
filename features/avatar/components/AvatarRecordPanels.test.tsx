import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  AvatarInsightPanel,
  AvatarRecallPanel,
} from './AvatarRecordPanels';

describe('AvatarRecordPanels', () => {
  it('renders structured insight rows and tags', () => {
    render(
      <AvatarInsightPanel
        insight={{
          fact: '完成了一次复盘',
          action: '写下关键动作',
          feeling: '感动',
          thought: '',
          result: '更清楚下一步',
          moodTags: ['感动'],
          eventTags: ['个人成长'],
          completeness: 80,
          nextQuestion: null,
          evidenceEntryIds: [],
        }}
      />,
    );

    expect(screen.getByText('已识别')).not.toBeNull();
    expect(screen.getByText('80%')).not.toBeNull();
    expect(screen.getByText('完成了一次复盘')).not.toBeNull();
    expect(screen.getAllByText('感动').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('个人成长')).not.toBeNull();
    expect(screen.getByText('等待来源')).not.toBeNull();
  });

  it('shows inspectable confirmed evidence for an insight', () => {
    const onSelectEntry = vi.fn();
    render(
      <AvatarInsightPanel
        insight={{
          fact: '今天又遇到相似问题',
          action: null,
          feeling: null,
          thought: null,
          result: null,
          moodTags: [],
          eventTags: [],
          completeness: 20,
          nextQuestion: null,
          evidenceEntryIds: ['entry-1'],
        }}
        evidence={[
          {
            id: 'memory-1',
            sourceEntryId: 'entry-1',
            title: '上次复盘',
            excerpt: '先澄清目标',
            tags: [],
            score: 1,
            createdAt: 1,
            reason: '同主题',
          },
        ]}
        onSelectEntry={onSelectEntry}
      />,
    );

    expect(screen.getByText('1 条来源')).not.toBeNull();
    fireEvent.click(screen.getByText('上次复盘'));
    expect(onSelectEntry).toHaveBeenCalledWith('entry-1');
  });

  it('renders top recalled memories only', () => {
    render(
      <AvatarRecallPanel
        memories={[
          {
            id: '1',
            sourceEntryId: '1',
            title: '记录一',
            excerpt: '第一条',
            tags: [],
            score: 3,
            createdAt: 1,
            reason: '关键词关联',
          },
          {
            id: '2',
            sourceEntryId: '2',
            title: '记录二',
            excerpt: '第二条',
            tags: [],
            score: 2,
            createdAt: 2,
            reason: '标签关联',
          },
          {
            id: '3',
            sourceEntryId: '3',
            title: '记录三',
            excerpt: '第三条',
            tags: [],
            score: 1,
            createdAt: 3,
            reason: '关键词关联',
          },
        ]}
      />,
    );

    expect(screen.getByText('3')).not.toBeNull();
    expect(screen.getByText('第一条')).not.toBeNull();
    expect(screen.getByText('第二条')).not.toBeNull();
    expect(screen.queryByText('第三条')).toBeNull();
  });

});
