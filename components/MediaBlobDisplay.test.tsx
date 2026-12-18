import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MaterialPreview } from '../features/now/components/MaterialPreview';
import { PastEntryMedia } from './PastEntryMedia';
import type { DiaryEntry } from '../types';

vi.mock('../hooks/useResolvedMediaUrl', () => ({
  useResolvedMediaUrl: ({ blobId, url }: { blobId?: string; url?: string }) =>
    blobId ? `blob:${blobId}` : url,
}));

const materials = [
  { id: 'image', type: 'image' as const, url: '', blobId: 'image-id', sort_order: 0 },
  { id: 'video', type: 'video' as const, url: '', blobId: 'video-id', sort_order: 1 },
];

describe('blob media display', () => {
  it('renders Now image and video previews', () => {
    const { container } = render(
      <MaterialPreview
        materials={materials}
        onRemove={vi.fn()}
        onUpdateDescription={vi.fn()}
        onReplaceLink={vi.fn()}
      />,
    );
    expect(container.querySelector('img')?.getAttribute('src')).toBe('blob:image-id');
    expect(container.querySelector('video')?.getAttribute('src')).toBe('blob:video-id');
  });

  it('shows an add tile for one to eight images and opens the image viewer', () => {
    const onAdd = vi.fn();
    const imageList = Array.from({ length: 2 }, (_, index) => ({
      id: `i${index}`,
      type: 'image' as const,
      url: `https://example.com/${index}.png`,
      sort_order: index,
    }));
    const { container, rerender } = render(
      <MaterialPreview
        materials={imageList}
        onAddImage={onAdd}
        onRemove={vi.fn()}
        onUpdateDescription={vi.fn()}
        onReplaceLink={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: '添加图片' }));
    expect(onAdd).toHaveBeenCalledOnce();
    fireEvent.click(screen.getAllByRole('button', { name: /查看图片/ })[0]);
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '下一张' }));
    expect(screen.getByRole('dialog').querySelector('img')?.getAttribute('src')).toBe(
      'https://example.com/1.png',
    );
    fireEvent.click(screen.getByRole('button', { name: '关闭' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    const nine = Array.from({ length: 9 }, (_, index) => ({ ...imageList[0], id: `nine${index}` }));
    rerender(
      <MaterialPreview
        materials={nine}
        onAddImage={onAdd}
        onRemove={vi.fn()}
        onUpdateDescription={vi.fn()}
        onReplaceLink={vi.fn()}
      />,
    );
    expect(container.querySelectorAll('.now-material--image')).toHaveLength(9);
    expect(screen.queryByRole('button', { name: '添加图片' })).toBeNull();
  });

  it.each(['archive', 'mobile'] as const)('renders Past image and video in %s', (variant) => {
    const entry: DiaryEntry = {
      id: 'entry',
      title: 'Entry',
      content: '',
      createdAt: Date.now(),
      tags: [],
      isLocked: false,
      nowMaterials: materials,
    };
    const { container } = render(<PastEntryMedia entry={entry} variant={variant} />);
    expect(container.querySelector('img')?.getAttribute('src')).toBe('blob:image-id');
    expect(container.querySelector('video')?.getAttribute('src')).toBe('blob:video-id');
    expect(screen.getAllByRole('img')).toHaveLength(1);
  });
});
