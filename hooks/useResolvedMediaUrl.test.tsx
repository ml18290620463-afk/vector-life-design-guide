import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAppStore } from '../stores/appStore';
import { getMediaBlob } from '../services/mediaBlobService';
import { useResolvedMediaUrl } from './useResolvedMediaUrl';

vi.mock('../services/mediaBlobService', () => ({ getMediaBlob: vi.fn() }));

const read = vi.mocked(getMediaBlob);
const create = vi.fn();
const revoke = vi.fn();

beforeEach(() => {
  useAppStore.setState({ isUnlocked: true, masterPassword: 'secret' });
  read.mockReset();
  create.mockReset().mockReturnValue('blob:preview');
  revoke.mockReset();
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke }));
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useResolvedMediaUrl', () => {
  it('resolves media without a password in an unprotected vault', async () => {
    useAppStore.setState({ isUnlocked: false, masterPassword: null });
    read.mockResolvedValue(new Blob(['image']));
    const { result } = renderHook(() => useResolvedMediaUrl({ blobId: 'plain' }));
    await waitFor(() => expect(result.current).toBe('blob:preview'));
  });
  it('resolves a blob and revokes it on unmount', async () => {
    read.mockResolvedValue(new Blob(['image']));
    const { result, unmount } = renderHook(() => useResolvedMediaUrl({ blobId: 'a' }));
    await waitFor(() => expect(result.current).toBe('blob:preview'));
    unmount();
    expect(revoke).toHaveBeenCalledWith('blob:preview');
  });

  it('revokes the old URL on id change and on locking', async () => {
    read.mockResolvedValue(new Blob(['image']));
    create.mockReturnValueOnce('blob:a').mockReturnValueOnce('blob:b');
    const { result, rerender } = renderHook(({ id }) => useResolvedMediaUrl({ blobId: id }), {
      initialProps: { id: 'a' },
    });
    await waitFor(() => expect(result.current).toBe('blob:a'));
    rerender({ id: 'b' });
    await waitFor(() => expect(result.current).toBe('blob:b'));
    expect(revoke).toHaveBeenCalledWith('blob:a');
    act(() => useAppStore.setState({ isUnlocked: false, masterPassword: null }));
    expect(result.current).toBeUndefined();
    expect(revoke).toHaveBeenCalledWith('blob:b');
  });

  it('revokes a URL created after unmount', async () => {
    let finish!: (blob: Blob) => void;
    read.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const { unmount } = renderHook(() => useResolvedMediaUrl({ blobId: 'a' }));
    unmount();
    await act(async () => {
      finish(new Blob(['late']));
    });
    expect(revoke).toHaveBeenCalledWith('blob:preview');
  });

  it.each(['data:image/png;base64,AAAA', 'https://example.com/image.png'])(
    'passes through legacy URL %s',
    (url) => {
      const { result } = renderHook(() => useResolvedMediaUrl({ url }));
      expect(result.current).toBe(url);
      expect(read).not.toHaveBeenCalled();
    },
  );

  it('gracefully handles read failure', async () => {
    read.mockRejectedValue(new Error('unavailable'));
    const { result } = renderHook(() => useResolvedMediaUrl({ blobId: 'a' }));
    await waitFor(() => expect(read).toHaveBeenCalledWith('a'));
    expect(result.current).toBeUndefined();
    expect(create).not.toHaveBeenCalled();
  });
});
