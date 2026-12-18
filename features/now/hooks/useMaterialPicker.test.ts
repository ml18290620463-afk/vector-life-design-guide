import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useMaterialPicker } from './useMaterialPicker';
import { putMediaBlob } from '../../../services/mediaBlobService';
import { cleanupDeletedEntryMedia } from '../../../services/mediaBlobReferences';

vi.mock('../../../services/mediaBlobService', () => ({ putMediaBlob: vi.fn() }));
vi.mock('../../../services/mediaBlobReferences', () => ({ cleanupDeletedEntryMedia: vi.fn() }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(putMediaBlob).mockResolvedValue();
  vi.mocked(cleanupDeletedEntryMedia).mockResolvedValue();
});
describe('material import', () => {
  it('clears a failed upload after a successful retry', async () => {
    vi.mocked(putMediaBlob).mockRejectedValueOnce(new Error('locked'));
    const onAdd = vi.fn();
    const { result } = renderHook(() =>
      useMaterialPicker({ materials: [], onAdd, onError: vi.fn() }),
    );
    await act(async () =>
      result.current.addFiles([new File(['x'], 'x.png', { type: 'image/png' })]),
    );
    expect(result.current.failures).toHaveLength(1);
    await act(async () => result.current.retryFailure(result.current.failures[0].id));
    expect(result.current.failures).toHaveLength(0);
    expect(onAdd).toHaveBeenCalledOnce();
  });
  it.each(['image', 'video'] as const)('stores %s as binary metadata', async (type) => {
    const onAdd = vi.fn();
    const onError = vi.fn();
    const { result } = renderHook(() => useMaterialPicker({ materials: [], onAdd, onError }));
    const file = new File(['test'], type === 'image' ? 'file.png' : 'file.mp4', {
      type: type === 'image' ? 'image/png' : 'video/mp4',
    });
    await act(async () => result.current.addFiles([file], type));
    const material = onAdd.mock.calls[0][0][0];
    expect(putMediaBlob).toHaveBeenCalledWith(material.blobId, file);
    expect(material).toMatchObject({
      url: '',
      mimeType: file.type,
      size: file.size,
      name: file.name,
    });
    expect(onError).not.toHaveBeenCalled();
  });
  it('retains the video limit message until a replacement succeeds, including drag and drop', async () => {
    const onError = vi.fn();
    const { result } = renderHook(() =>
      useMaterialPicker({ materials: [], onAdd: vi.fn(), onError }),
    );
    const file = new File(['x'], 'large.mp4', { type: 'video/mp4' });
    Object.defineProperty(file, 'size', { value: 257 * 1024 * 1024 });
    await act(async () => result.current.addFiles([file]));
    expect(onError).toHaveBeenCalledWith('视频不能超过 256 MiB');
    expect(result.current.failures).toMatchObject([
      { message: '视频不能超过 256 MiB', reselectVideo: true },
    ]);
    expect(putMediaBlob).not.toHaveBeenCalled();
    const replacement = new File(['ok'], 'replacement.mp4', { type: 'video/mp4' });
    Object.defineProperty(replacement, 'size', { value: 205243073 });
    await act(async () => result.current.addFiles([replacement], 'video'));
    expect(putMediaBlob).toHaveBeenCalledWith(expect.any(String), replacement);
    expect(result.current.hasFailures()).toBe(false);
  });
  it('cleans up a completed write after unmount', async () => {
    let finish!: () => void;
    vi.mocked(putMediaBlob).mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const onAdd = vi.fn();
    const hook = renderHook(() => useMaterialPicker({ materials: [], onAdd, onError: vi.fn() }));
    let task!: Promise<void>;
    act(() => {
      task = hook.result.current.addFiles([new File(['x'], 'x.png', { type: 'image/png' })]);
    });
    await vi.waitFor(() => expect(finish).toBeTypeOf('function'));
    hook.unmount();
    await act(async () => {
      finish();
      await task;
    });
    expect(onAdd).not.toHaveBeenCalled();
    expect(cleanupDeletedEntryMedia).toHaveBeenCalledOnce();
  });
});

describe('upload selection rules', () => {
  it('truncates to nine and isolates a failed write', async () => {
    vi.mocked(putMediaBlob).mockRejectedValueOnce(new Error('failed'));
    const onAdd = vi.fn(),
      onError = vi.fn();
    const { result } = renderHook(() => useMaterialPicker({ materials: [], onAdd, onError }));
    await act(async () =>
      result.current.addFiles(
        Array.from({ length: 11 }, (_, i) => new File(['x'], `${i}.png`, { type: 'image/png' })),
      ),
    );
    expect(putMediaBlob).toHaveBeenCalledTimes(9);
    expect(onAdd.mock.calls[0][0]).toHaveLength(8);
    expect(onError).toHaveBeenCalledWith(expect.stringContaining('最多只能上传 9 张'));
  });
  it('keeps the first media type when a selection is mixed', async () => {
    const onAdd = vi.fn(),
      onError = vi.fn();
    const { result } = renderHook(() => useMaterialPicker({ materials: [], onAdd, onError }));
    await act(async () =>
      result.current.addFiles([new File(['x'], 'a.png'), new File(['x'], 'a.mp4')]),
    );
    expect(onAdd.mock.calls[0][0]).toHaveLength(1);
    expect(onAdd.mock.calls[0][0][0].type).toBe('image');
    expect(onError).toHaveBeenCalledWith(expect.stringContaining('图片与视频不能同时上传'));
  });
});
