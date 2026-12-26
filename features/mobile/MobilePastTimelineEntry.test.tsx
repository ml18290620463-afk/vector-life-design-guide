import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MobilePastTimelineEntry } from './MobilePastTimelineEntry';
import type { DiaryEntry } from '../../types';

const makeEntry = (content: string): DiaryEntry => ({
  id: 'entry-mobile-timeline',
  title: '2026年7月6日13点45分',
  content,
  createdAt: Date.parse('2026-07-06T13:45:00+08:00'),
  updatedAt: Date.parse('2026-07-06T13:45:00+08:00'),
  tags: ['心情:感动', '事件:个人成长'],
  isLocked: false,
});

const renderEntry = (entry: DiaryEntry, options?: { highlight?: boolean }) =>
  render(<MobilePastTimelineEntry entry={entry} highlight={options?.highlight} language="zh" />);

describe('MobilePastTimelineEntry', () => {
  it('keeps tags below the record and exposes a keyboard equivalent to tapping the text', () => {
    const onAppendSupplement = vi.fn().mockResolvedValue(undefined);
    const { container } = render(
      <MobilePastTimelineEntry
        entry={makeEntry('今天保存了一段录音。')}
        language="zh"
        onAppendSupplement={onAppendSupplement}
      />,
    );

    expect(container.querySelector('time')?.getAttribute('datetime')).toBe(
      '2026-07-06T05:45:00.000Z',
    );
    expect(screen.queryByText('2026年7月6日13点45分')).toBeNull();
    expect(screen.getByText('#感动')).not.toBeNull();
    expect(screen.getByText('#个人成长')).not.toBeNull();
    expect(screen.queryByText('心情:感动')).toBeNull();
    expect(screen.queryByText('事件:个人成长')).toBeNull();
    const details = screen.getByRole('button', { name: '记录详情' });
    expect(details.getAttribute('aria-haspopup')).toBe('dialog');
    expect(details.getAttribute('aria-describedby')).toBe(container.querySelector('time')?.id);
    expect(screen.queryByText('补充')).toBeNull();
    fireEvent.click(screen.getByText('今天保存了一段录音。'));
    expect(screen.getByRole('dialog', { name: '记录详情' })).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(document.activeElement).toBe(details);
    fireEvent.click(details);
    fireEvent.click(screen.getByRole('button', { name: '补充' }));
    expect(screen.getByRole('dialog', { name: '补充经历' })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: '记录详情' })).toBeNull();
  });

  it('allows reading without suggesting a follow-up or starting a draft', () => {
    const onExtract = vi.fn();
    const onAppendSupplement = vi.fn();
    const entry = makeEntry('看云。');
    const props = { entry, onExtract, onAppendSupplement, language: 'zh' as const };
    const view = render(<MobilePastTimelineEntry {...props} />);
    expect(screen.queryByText('提炼原则')).toBeNull();
    expect(screen.queryByText('补充')).toBeNull();
    fireEvent.click(screen.getByText('看云。'));
    expect(screen.getByText('提炼原则')).toBeTruthy();
    expect(screen.getByText('补充')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('关闭'));
    expect(onExtract).not.toHaveBeenCalled();
    expect(onAppendSupplement).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('看云。'));
    fireEvent.click(screen.getByText('提炼原则'));
    expect(onExtract).toHaveBeenCalledTimes(1);
    view.rerender(<MobilePastTimelineEntry {...props} extracting />);
    expect(screen.queryByRole('dialog')).toBeNull();
    view.rerender(<MobilePastTimelineEntry {...props} />);
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('关闭'));
    expect(screen.queryByRole('dialog')).toBeNull();
    view.rerender(<MobilePastTimelineEntry {...props} entry={{ ...entry, isLocked: true }} />);
    fireEvent.click(screen.getByText('看云。'));
    expect(screen.queryByText('提炼原则')).toBeNull();
    fireEvent.click(screen.getByLabelText('关闭'));
    view.rerender(<MobilePastTimelineEntry {...props} selectionMode />);
    fireEvent.click(screen.getByText('看云。'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps original text intact while toggling the line preview', () => {
    const longText = '记'.repeat(101);
    renderEntry(makeEntry(longText));

    expect(screen.getByText(longText)).not.toBeNull();
    expect(screen.queryByText('展开全文')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '展开记录内容' }));
    expect(screen.getByText(longText)).not.toBeNull();
    expect(screen.getByRole('button', { name: '收起记录内容' }).getAttribute('aria-expanded')).toBe(
      'true',
    );
  });

  it('shows images, videos and links before the record is expanded', () => {
    const entry = makeEntry('包含媒体的记录。');
    entry.attachment = {
      type: 'image',
      name: '现场照片.png',
      data: 'data:image/png;base64,AAAA',
      mimeType: 'image/png',
    };
    entry.nowMaterials = [
      {
        id: 'video-1',
        type: 'video',
        url: 'data:video/mp4;base64,BBBB',
        meta: { title: '现场视频' },
        sort_order: 0,
      },
      {
        id: 'link-1',
        type: 'link',
        url: 'https://example.com',
        meta: { title: '参考链接' },
        sort_order: 1,
      },
    ];

    const { container } = renderEntry(entry);

    expect(screen.getByAltText('现场照片.png')).not.toBeNull();
    expect(container.querySelector('video')).not.toBeNull();
    expect(screen.getByRole('link', { name: '参考链接' })).not.toBeNull();
    expect(screen.queryByRole('button', { name: '展开记录内容' })).toBeNull();
  });

  it('shows one timestamp without a redundant latest badge', () => {
    const { container } = renderEntry(makeEntry('刚刚写入。'), { highlight: true });

    expect(screen.queryByText('最新写入')).toBeNull();
    expect(container.querySelectorAll('time')).toHaveLength(1);
    expect(container.querySelector('.mobile-past-timeline__time')).toBeNull();
    const navigator = container.querySelector('.past-record__date');
    expect(navigator?.getAttribute('datetime')).toBe('2026-07-06T05:45:00.000Z');
    expect(navigator?.textContent).toMatch(/\d{2}:\d{2}/);
  });

  it('does not show a detail action, expand control, or private noise for a short private record', () => {
    renderEntry(makeEntry('今天保存了一段录音。'));

    expect(screen.queryByRole('button', { name: '查看记录' })).toBeNull();
    expect(screen.queryByRole('button', { name: '展开记录内容' })).toBeNull();
    expect(screen.queryByRole('button', { name: '仅自己可见' })).toBeNull();
    expect(screen.queryByRole('img', { name: 'AI 可见' })).toBeNull();
  });

  it('does not repeat access badges in the timeline', () => {
    renderEntry({ ...makeEntry('今天保存了一段录音。'), aiVisibility: 'allowed' });

    expect(document.querySelector('.past-record__ai-badge')).toBeNull();
  });
});

it('labels a thematic recall without presenting it as a literal match', () => {
  render(
    <MobilePastTimelineEntry
      entry={makeEntry('一次情绪起伏的记录。')}
      language="zh"
      searchQuery="焦虑"
      searchMatchKind="related"
    />,
  );
  expect(screen.getByText('主题相近')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /正文|标题|标签/ })).toBeNull();
});

it('does not show a related label for an exact result', () => {
  render(
    <MobilePastTimelineEntry
      entry={makeEntry('一次内容匹配的记录。')}
      language="zh"
      searchQuery="content"
      searchMatchKind="exact"
    />,
  );
  expect(screen.queryByText('主题相近')).toBeNull();
});

it('shows one matched passage and keeps the original long text in details', () => {
  const content = '海浪。'.repeat(90) + 'LightHouse' + '礁石。'.repeat(90);
  const { container } = render(
    <MobilePastTimelineEntry
      entry={makeEntry(content)}
      language="en"
      searchQuery="lighthouse"
      onAppendSupplement={vi.fn()}
    />,
  );
  const preview = container.querySelector('.past-record__excerpt')!;
  expect(preview.textContent).toMatch(/^….*LightHouse.*…$/);
  expect(preview.textContent!.length).toBeLessThan(115);
  expect(container.querySelector('.past-search-match')).toBeNull();
  const mark = preview.querySelector('mark')!;
  expect(mark.textContent).toBe('LightHouse');
  fireEvent.click(mark);
  expect(screen.getByRole('dialog').textContent).toContain(content);
});
