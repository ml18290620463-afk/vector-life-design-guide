import { afterEach, describe, expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import {
  abortAvatarStreamOnDisconnect,
  CHAT_CHUNK_IDLE_TIMEOUT_MS,
  CHAT_TTFT_TIMEOUT_MS,
  CHAT_TOTAL_TIMEOUT_MS,
  createAvatarStreamTimeouts,
} from './avatarStreamLifecycle';

describe('avatar stream lifecycle', () => {
  afterEach(() => vi.useRealTimers());

  it('allows a 25 second stream when its first chunk arrives before the TTFT limit', () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    const timers = createAvatarStreamTimeouts(controller);
    vi.advanceTimersByTime(1_000);
    timers.markChunk();
    vi.advanceTimersByTime(CHAT_CHUNK_IDLE_TIMEOUT_MS - 1);
    expect(controller.signal.aborted).toBe(false);
    vi.advanceTimersByTime(1);
    expect(controller.signal.aborted).toBe(true);
    timers.dispose();
  });

  it('aborts when no first chunk arrives before the TTFT limit', () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    const timers = createAvatarStreamTimeouts(controller);
    vi.advanceTimersByTime(CHAT_TTFT_TIMEOUT_MS - 1);
    expect(controller.signal.aborted).toBe(false);
    vi.advanceTimersByTime(1);
    expect(controller.signal.aborted).toBe(true);
    timers.dispose();
  });

  it('enforces the total duration even while chunks keep arriving', () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    const timers = createAvatarStreamTimeouts(controller);
    for (let elapsed = 0; elapsed < CHAT_TOTAL_TIMEOUT_MS; elapsed += 10_000) {
      vi.advanceTimersByTime(10_000);
      timers.markChunk();
    }
    expect(controller.signal.aborted).toBe(true);
    timers.dispose();
  });

  it('aborts upstream work when the client disconnects before the response ends', () => {
    const response = new EventEmitter() as EventEmitter & { writableEnded: boolean };
    response.writableEnded = false;
    const controller = new AbortController();
    const detach = abortAvatarStreamOnDisconnect(response, controller);
    response.emit('close');
    expect(controller.signal.aborted).toBe(true);
    detach();
  });
});
