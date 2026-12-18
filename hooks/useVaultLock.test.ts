import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppState } from '../types';
import { useVaultLock } from './useVaultLock';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('workspace locking', () => {
  it('offers no lock action on a vault without a password', () => {
    const { result } = renderHook(() => useVaultLock(false, vi.fn()));
    expect(result.current.controls.lockVault).toBeUndefined();
  });

  it('hides content before draft writes complete and only locks once', async () => {
    const enter = vi.fn();
    const { result } = renderHook(() => useVaultLock(true, enter));
    let resolve: (value: boolean) => void = () => {};
    const pending = new Promise<boolean>((done) => {
      resolve = done;
    });
    const write = vi.fn(() => pending);
    const inactive = vi.fn();
    result.current.controls.register(inactive)();
    result.current.controls.register(write);
    act(() => {
      result.current.controls.lockVault!();
      result.current.controls.lockVault!();
    });
    expect(result.current.locking).toBe(true);
    expect(enter).not.toHaveBeenCalled();
    expect(write).toHaveBeenCalledOnce();
    expect(inactive).not.toHaveBeenCalled();
    await act(async () => resolve(true));
    expect(enter).toHaveBeenCalledExactlyOnceWith(AppState.LOGIN);
    expect(result.current.locking).toBe(false);
    expect(result.current.draftWarning).toBe(false);
  });

  it('locks and warns when a writer rejects or a conflict prevents a save', async () => {
    const enter = vi.fn();
    const { result } = renderHook(() => useVaultLock(true, enter));
    result.current.controls.register(() => false);
    result.current.controls.register(() => Promise.reject(new Error('storage unavailable')));
    await act(async () => result.current.controls.lockVault!());
    expect(enter).toHaveBeenCalledExactlyOnceWith(AppState.LOGIN);
    expect(result.current.draftWarning).toBe(true);
  });

  it('revokes the session even if storage hangs', async () => {
    vi.useFakeTimers();
    const enter = vi.fn();
    const { result } = renderHook(() => useVaultLock(true, enter));
    result.current.controls.register(() => new Promise(() => {}));
    act(() => result.current.controls.lockVault!());
    expect(result.current.locking).toBe(true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5001);
    });
    expect(enter).toHaveBeenCalledExactlyOnceWith(AppState.LOGIN);
    expect(result.current.draftWarning).toBe(true);
  });
});
