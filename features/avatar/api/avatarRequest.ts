import { assertAIPrivacyUnchanged } from '../../../services/aiPrivacy';
import { subscribeVault } from '../../../services/vaultTransaction';
import { accountSessionGeneration } from '../../../services/account/auth';
import { currentAccountId } from '../../../services/accountScope';
import { useAppStore } from '../../../stores/appStore';

/** Guard the entire response lifecycle, including JSON parsing. Aborting cannot
 * retract data already transmitted to a provider. */
export async function avatarRequest<T>(token: string, url: string, init: RequestInit) {
  const controller = new AbortController();
  const session = useAppStore.getState();
  const account = currentAccountId();
  const generation = accountSessionGeneration();
  const caller = init.signal;
  const abort = () => controller.abort();
  const assertSession = () => {
    const now = useAppStore.getState();
    if (
      now.isUnlocked !== session.isUnlocked ||
      now.masterPassword !== session.masterPassword ||
      accountSessionGeneration() !== generation ||
      currentAccountId() !== account
    ) {
      controller.abort();
    }
    controller.signal.throwIfAborted();
  };
  const unsubscribeSession = useAppStore.subscribe(() => {
    try {
      assertSession();
    } catch {
      abort();
    }
  });
  const unsubscribe = subscribeVault(() => {
    try {
      assertSession();
    } catch {
      return;
    }
    void assertAIPrivacyUnchanged(token).catch(abort);
  });
  caller?.addEventListener('abort', abort, { once: true });
  if (caller?.aborted) abort();
  try {
    await assertAIPrivacyUnchanged(token);
    assertSession();
    const response = await fetch(url, { ...init, signal: controller.signal });
    const result = (await response.json()) as T;
    await assertAIPrivacyUnchanged(token);
    assertSession();
    return { response, result };
  } finally {
    unsubscribe();
    unsubscribeSession();
    caller?.removeEventListener('abort', abort);
  }
}

export async function avatarStreamRequest(
  token: string,
  url: string,
  init: RequestInit,
  onDelta: (text: string) => void,
): Promise<string> {
  const controller = new AbortController();
  const session = useAppStore.getState();
  const account = currentAccountId();
  const generation = accountSessionGeneration();
  const caller = init.signal;
  const abort = () => controller.abort();
  const assertSession = () => {
    const now = useAppStore.getState();
    if (
      now.isUnlocked !== session.isUnlocked ||
      now.masterPassword !== session.masterPassword ||
      accountSessionGeneration() !== generation ||
      currentAccountId() !== account
    )
      controller.abort();
    controller.signal.throwIfAborted();
  };
  const unsubscribeSession = useAppStore.subscribe(() => {
    try {
      assertSession();
    } catch {
      abort();
    }
  });
  const unsubscribe = subscribeVault(() => {
    try {
      assertSession();
    } catch {
      return;
    }
    void assertAIPrivacyUnchanged(token).catch(abort);
  });
  caller?.addEventListener('abort', abort, { once: true });
  if (caller?.aborted) abort();
  try {
    await assertAIPrivacyUnchanged(token);
    assertSession();
    const response = await fetch(url, { ...init, signal: controller.signal });
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(body.error || `avatar_request_${response.status}`);
    }
    const isJson = response.headers?.get?.('content-type')?.includes('application/json') ?? false;
    if (!response.body || isJson) {
      const body = (await response.json()) as { reply?: string; error?: string };
      if (!response.ok || typeof body.reply !== 'string' || !body.reply.trim())
        throw new Error(body.error || 'model_unavailable');
      await assertAIPrivacyUnchanged(token);
      assertSession();
      onDelta(body.reply);
      return body.reply.trim();
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let reply = '';
    const consumeEvent = (event: string) => {
      const lines = event.replace(/\r\n/g, '\n').split('\n');
      const type = lines
        .find((line) => line.startsWith('event:'))
        ?.slice(6)
        .trim();
      const dataLines = lines.filter((line) => line.startsWith('data:'));
      if (!dataLines.length) return;
      const dataText = dataLines.map((line) => line.slice(5).trimStart()).join('\n');
      const data = JSON.parse(dataText) as {
        text?: string;
        reply?: string;
        error?: string;
        partialReply?: string;
      };
      if (type === 'delta' && typeof data.text === 'string') {
        reply += data.text;
        onDelta(data.text);
      } else if (type === 'done' && typeof data.reply === 'string') {
        reply = data.reply;
      } else if (type === 'error') {
        if (typeof data.partialReply === 'string' && data.partialReply.length > reply.length) {
          reply = data.partialReply;
        }
        throw new Error(data.error || 'model_unavailable');
      }
    };
    try {
      while (true) {
        assertSession();
        const { value, done } = await reader.read();
        await assertAIPrivacyUnchanged(token);
        assertSession();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split(/\r?\n\r?\n/);
        buffer = events.pop() ?? '';
        for (const event of events) consumeEvent(event);
      }
      buffer += decoder.decode();
      if (buffer.trim()) consumeEvent(buffer);
    } finally {
      if (controller.signal.aborted) void reader.cancel().catch(() => undefined);
      reader.releaseLock();
    }
    await assertAIPrivacyUnchanged(token);
    assertSession();
    if (!reply.trim()) throw new Error('model_unavailable');
    return reply.trim();
  } finally {
    unsubscribe();
    unsubscribeSession();
    caller?.removeEventListener('abort', abort);
  }
}
