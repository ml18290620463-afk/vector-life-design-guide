export const CHAT_TTFT_TIMEOUT_MS = 20_000;
export const CHAT_CHUNK_IDLE_TIMEOUT_MS = 25_000;
export const CHAT_TOTAL_TIMEOUT_MS = 90_000;

export function createAvatarStreamTimeouts(controller: AbortController) {
  let phaseTimer: ReturnType<typeof setTimeout> | undefined;
  const totalTimer = setTimeout(() => controller.abort(), CHAT_TOTAL_TIMEOUT_MS);
  const armPhaseTimer = (timeoutMs: number) => {
    if (phaseTimer) clearTimeout(phaseTimer);
    phaseTimer = setTimeout(() => controller.abort(), timeoutMs);
  };
  armPhaseTimer(CHAT_TTFT_TIMEOUT_MS);
  return {
    markChunk: () => armPhaseTimer(CHAT_CHUNK_IDLE_TIMEOUT_MS),
    dispose: () => {
      clearTimeout(totalTimer);
      if (phaseTimer) clearTimeout(phaseTimer);
    },
  };
}

export function abortAvatarStreamOnDisconnect(
  response: NodeJS.EventEmitter & { writableEnded: boolean },
  controller: AbortController,
) {
  const onClose = () => {
    if (!response.writableEnded) controller.abort();
  };
  response.on('close', onClose);
  return () => response.off('close', onClose);
}
