type EmbedWorkerResponse =
  | { requestId: string; type: 'result'; vectors: number[][] }
  | { message: string; requestId: string; type: 'error' };

type PendingRequest = {
  abortCleanup?: () => void;
  reject: (reason?: unknown) => void;
  resolve: (vectors: number[][]) => void;
  timeoutId: ReturnType<typeof setTimeout>;
};

export const EMBEDDING_TIMEOUT_MS = 15_000;
const pendingRequests = new Map<string, PendingRequest>();
let embeddingWorker: Worker | null = null;
let requestCounter = 0;

const rejectPendingRequests = (reason: Error) => {
  for (const pending of pendingRequests.values()) {
    clearTimeout(pending.timeoutId);
    pending.abortCleanup?.();
    pending.reject(reason);
  }
  pendingRequests.clear();
};

const resetWorker = (reason: Error) => {
  embeddingWorker?.terminate();
  embeddingWorker = null;
  rejectPendingRequests(reason);
};

const getWorker = (): Worker => {
  if (embeddingWorker) return embeddingWorker;
  if (typeof Worker === 'undefined') {
    throw new Error('Local neural embeddings are unavailable in this environment');
  }

  embeddingWorker = new Worker(new URL('./semanticEmbedding.worker.ts', import.meta.url), {
    name: 'vector-semantic-embedding',
    type: 'module',
  });
  embeddingWorker.onmessage = (event: MessageEvent<EmbedWorkerResponse>) => {
    const response = event.data;
    const pending = pendingRequests.get(response.requestId);
    if (!pending) return;
    clearTimeout(pending.timeoutId);
    pendingRequests.delete(response.requestId);
    pending.abortCleanup?.();

    if (response.type === 'error') {
      pending.reject(new Error(response.message));
    } else {
      pending.resolve(response.vectors);
    }
  };
  embeddingWorker.onerror = () => {
    resetWorker(new Error('Local neural embedding worker failed'));
  };
  return embeddingWorker;
};

export const embedTextsLocally = (
  texts: string[],
  options: { signal?: AbortSignal; timeoutMs?: number } = {},
): Promise<number[][]> => {
  if (texts.length === 0) return Promise.resolve([]);
  if (options.signal?.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'));
  const worker = getWorker();
  requestCounter += 1;
  const requestId = `semantic-${Date.now()}-${requestCounter}`;

  return new Promise<number[][]>((resolve, reject) => {
    const timeoutId = setTimeout(() => {
      pendingRequests.delete(requestId);
      options.signal?.removeEventListener('abort', abortRequest);
      reject(new Error('Local neural embedding timed out'));
      resetWorker(new Error('Local neural embedding timed out'));
    }, options.timeoutMs ?? EMBEDDING_TIMEOUT_MS);
    const abortRequest = () => {
      resetWorker(new DOMException('Aborted', 'AbortError'));
    };
    options.signal?.addEventListener('abort', abortRequest, { once: true });
    pendingRequests.set(requestId, {
      reject,
      resolve,
      timeoutId,
      abortCleanup: () => options.signal?.removeEventListener('abort', abortRequest),
    });
    try {
      worker.postMessage({ requestId, texts, type: 'embed' });
    } catch (error) {
      clearTimeout(timeoutId);
      pendingRequests.delete(requestId);
      options.signal?.removeEventListener('abort', abortRequest);
      reject(error);
    }
  });
};

export const disposeSemanticEmbeddingWorker = () => {
  resetWorker(new Error('Local neural embedding worker disposed'));
};
