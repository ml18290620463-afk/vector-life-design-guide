import { afterEach, describe, expect, it, vi } from 'vitest';
import { disposeSemanticEmbeddingWorker, embedTextsLocally } from './semanticEmbeddingClient';

class FakeWorker {
  static instances: FakeWorker[] = [];
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: (() => void) | null = null;
  postMessage = vi.fn();
  terminate = vi.fn();
  constructor() { FakeWorker.instances.push(this); }
}

describe('local embedding worker', () => {
  afterEach(() => {
    disposeSemanticEmbeddingWorker();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    FakeWorker.instances = [];
  });

  it('terminates the worker and rejects pending requests after 15 seconds', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('Worker', FakeWorker);
    const result = embedTextsLocally(['hello']);
    const rejected = expect(result).rejects.toThrow('timed out');
    await vi.advanceTimersByTimeAsync(15_000);
    await rejected;
    expect(FakeWorker.instances[0].terminate).toHaveBeenCalledOnce();
  });

  it('cancels the worker and rejects concurrent requests on abort', async () => {
    vi.stubGlobal('Worker', FakeWorker);
    const controller = new AbortController();
    const first = embedTextsLocally(['one'], { signal: controller.signal });
    const second = embedTextsLocally(['two']);
    const firstRejected = expect(first).rejects.toMatchObject({ name: 'AbortError' });
    const secondRejected = expect(second).rejects.toMatchObject({ name: 'AbortError' });
    controller.abort();
    await Promise.all([firstRejected, secondRejected]);
    expect(FakeWorker.instances[0].terminate).toHaveBeenCalledOnce();
  });

  it('rejects pending requests when the worker fails', async () => {
    vi.stubGlobal('Worker', FakeWorker);
    const result = embedTextsLocally(['hello']);
    const rejected = expect(result).rejects.toThrow('worker failed');
    FakeWorker.instances[0].onerror?.();
    await rejected;
  });
});
