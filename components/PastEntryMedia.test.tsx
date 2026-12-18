import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { PastEntryMedia } from './PastEntryMedia';
import type { DiaryEntry } from '../types';

vi.mock('../services/mediaBlobService', () => ({
  getMediaBlob: vi.fn(async () => null),
}));

const makeEntry = (overrides: Partial<DiaryEntry> = {}): DiaryEntry => ({
  id: 'media-entry',
  title: 'Media Entry',
  content: '正文\n素材:\n- audio: data:audio/webm;base64,BBBB\n- link: https://example.com',
  createdAt: Date.UTC(2026, 6, 13),
  tags: [],
  isLocked: false,
  nowMaterials: [
    {
      id: 'image-1',
      type: 'image',
      url: 'data:image/png;base64,AAAA',
      meta: { title: '图片素材' },
      sort_order: 0,
    },
    {
      id: 'audio-1',
      type: 'audio',
      url: 'data:audio/webm;base64,CCCC',
      meta: { title: '录音 5s' },
      sort_order: 1,
    },
  ],
  ...overrides,
});

describe('PastEntryMedia', () => {
  it.each(['archive', 'mobile'] as const)(
    'keeps %s usable while a stored video is unresolved or missing',
    async (variant) => {
      const { container } = render(
        <PastEntryMedia
          variant={variant}
          entry={makeEntry({
            content: '本地视频',
            nowMaterials: [
              {
                id: 'stored-video',
                type: 'video',
                url: '',
                blobId: 'missing-video',
                sort_order: 0,
              },
              { id: 'link', type: 'link', url: 'https://example.com', sort_order: 1 },
            ],
          })}
        />,
      );
      expect(container.querySelector('video')).toBeNull();
      expect(screen.getByText('https://example.com')).toBeTruthy();
      await act(async () => {});
      expect(container.querySelector('video')).toBeNull();
      expect(screen.getByText('https://example.com')).toBeTruthy();
    },
  );

  it.each(['archive', 'mobile'] as const)(
    'fits portrait and landscape video to its source in %s',
    (variant) => {
      const { container } = render(
        <PastEntryMedia
          variant={variant}
          entry={makeEntry({
            content: '视频',
            nowMaterials: [
              { id: 'video', type: 'video', url: 'data:video/mp4;base64,AAAA', sort_order: 0 },
            ],
          })}
        />,
      );
      const video = screen.getByLabelText('视频素材');
      Object.defineProperties(video, {
        videoWidth: { configurable: true, value: 1080 },
        videoHeight: { configurable: true, value: 1920 },
      });
      fireEvent.loadedMetadata(video);
      expect(parseFloat(video.style.aspectRatio)).toBe(0.5625);
      expect(video.parentElement?.style.width).toContain('202.5px');
      Object.defineProperties(video, {
        videoWidth: { configurable: true, value: 1920 },
        videoHeight: { configurable: true, value: 1080 },
      });
      fireEvent.loadedMetadata(video);
      expect(parseFloat(video.style.aspectRatio)).toBeCloseTo(16 / 9);
      expect(container.querySelector('.now-video-card')).toBeNull();
      expect(container.querySelector('.media-video-play')).toBeNull();
    },
  );

  it('opens images beyond the nine-tile preview', () => {
    render(
      <PastEntryMedia
        variant="mobile"
        entry={makeEntry({
          content: '相册',
          nowMaterials: Array.from({ length: 11 }, (_, i) => ({
            id: `image-${i}`,
            type: 'image',
            url: `data:image/png;base64,${i}`,
            meta: { title: `图片${i}` },
            sort_order: i,
          })),
        })}
      />,
    );
    const tiles = screen.getAllByRole('button', { name: /查看图片:/ });
    expect(tiles).toHaveLength(9);
    fireEvent.click(tiles[8]);
    fireEvent.click(screen.getByRole('button', { name: '下一张' }));
    fireEvent.click(screen.getByRole('button', { name: '下一张' }));
    expect(within(screen.getByRole('dialog')).getByAltText('图片10')).toBeTruthy();
    expect(screen.queryByRole('button', { name: '下一张' })).toBeNull();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it.each(['archive', 'mobile'] as const)(
    'renders a saved link once in %s with a separate description',
    (variant) => {
      const url = 'http://127.0.0.1:3000/now';
      render(
        <PastEntryMedia
          variant={variant}
          entry={makeEntry({
            content: '正文\n素材:\n- link: ' + url + '（用户说明：填什么？）',
            nowMaterials: [
              { id: 'link', type: 'link', url, description: '填什么？', sort_order: 0 },
            ],
          })}
        />,
      );
      expect(screen.getAllByRole('link')).toHaveLength(1);
      expect(screen.getByRole('link').getAttribute('href')).toBe(url);
      expect(screen.getAllByText('填什么？')).toHaveLength(1);
      expect(screen.queryByText(/用户说明/)).toBeNull();
    },
  );

  it('parses the description of a legacy-only link without corrupting its address', () => {
    render(
      <PastEntryMedia
        variant="mobile"
        entry={makeEntry({
          content: '正文\n素材:\n- link: https://example.com（用户说明：备注）',
          nowMaterials: [],
        })}
      />,
    );
    expect(screen.getByRole('link').getAttribute('href')).toBe('https://example.com');
    expect(screen.getByText('备注')).toBeTruthy();
  });

  it('renders archive media with the archive class contract', () => {
    const { container } = render(<PastEntryMedia entry={makeEntry()} variant="archive" />);

    expect(container.querySelector('.archive-entry-media')).not.toBeNull();
    expect(screen.getByAltText('图片素材')).toBeTruthy();
    expect(container.querySelectorAll('audio')).toHaveLength(2);
    expect(screen.getByText('https://example.com')).toBeTruthy();
    expect(screen.queryByText('原网站链接；备份仅保存地址。')).toBeNull();
  });

  it('renders mobile media with the mobile timeline class contract', () => {
    const { container } = render(
      <PastEntryMedia entry={makeEntry()} variant="mobile" language="zh" />,
    );

    expect(container.querySelector('.mobile-past-timeline__materials')).not.toBeNull();
    expect(container.querySelector('.mobile-past-image-gallery')).not.toBeNull();
    expect(container.querySelectorAll('audio')).toHaveLength(2);
    expect(screen.getByText('https://example.com')).toBeTruthy();
    expect(screen.queryByText('原网站链接；备份仅保存地址。')).toBeNull();
  });

  it('renders structured attachments in both variants', () => {
    const entry = makeEntry({
      content: '正文',
      nowMaterials: [],
      attachment: {
        type: 'image',
        name: 'photo.png',
        data: 'data:image/png;base64,DDDD',
        mimeType: 'image/png',
      },
    });
    const { container, rerender } = render(<PastEntryMedia entry={entry} variant="archive" />);

    expect(screen.getByAltText('photo.png')).toBeTruthy();
    expect(container.querySelector('.archive-entry-media')).toBeNull();

    rerender(<PastEntryMedia entry={entry} variant="mobile" language="zh" />);
    expect(container.querySelector('.mobile-past-image-gallery')).not.toBeNull();
  });

  it('limits mobile images to a nine-cell grid', () => {
    const images = Array.from({ length: 10 }, (_, index) => ({
      id: `image-${index + 1}`,
      type: 'image' as const,
      url: `data:image/png;base64,${index}`,
      meta: { title: `图片 ${index + 1}` },
      sort_order: index,
    }));
    const { container } = render(
      <PastEntryMedia
        entry={makeEntry({
          content: '正文',
          nowMaterials: images,
          attachment: {
            type: 'image',
            name: 'attachment.png',
            data: 'data:image/png;base64,attachment',
            mimeType: 'image/png',
          },
        })}
        variant="mobile"
        language="zh"
      />,
    );

    expect(container.querySelectorAll('.mobile-past-image')).toHaveLength(9);
    expect(container.querySelector('.mobile-past-image-gallery')?.getAttribute('data-count')).toBe(
      '9',
    );
    expect(screen.getByText('+2')).toBeTruthy();
  });
});
