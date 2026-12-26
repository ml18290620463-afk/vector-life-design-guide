import type { AvatarSession } from '../features/avatar/types';
import type { AvatarOntologySnapshot } from './avatarOntologyStore';
import { ontologyPrivacyToken } from './aiPrivacy';
import type { ActionItem, Principle, DiaryEntry } from '../types';
import type { FutureState } from '../types/future';
import { DiaryStorageKeys as K } from './diaryStorage';

export function snapshotPrivacyToken(
  stored: AvatarOntologySnapshot,
  values: Record<string, unknown>,
) {
  return ontologyPrivacyToken(
    stored,
    (values[K.entries] ?? []) as DiaryEntry[],
    values[K.future] as FutureState | undefined,
    (values[K.actions] ?? []) as ActionItem[],
    (values[K.principles] ?? []) as Principle[],
  );
}

export class StaleAvatarReplyError extends Error {
  constructor(readonly indices: number[]) {
    super('来源或权限已变化，回复未保存');
  }
}

/** Check only appended replies against the same transaction that will persist them. */
export function assertFreshReplies(
  incoming: AvatarSession,
  offset: number,
  stored: AvatarOntologySnapshot,
  values: Record<string, unknown>,
) {
  const derived = incoming.messages
    .slice(offset)
    .flatMap((message, index) =>
      message.role === 'assistant' &&
      (message.aiPrivacyToken || message.references?.length || message.modelAssistance)
        ? [{ index: offset + index, token: message.aiPrivacyToken }]
        : [],
    );
  if (derived.length) {
    const token = snapshotPrivacyToken(stored, values);
    const expired = derived.filter((m) => m.token !== token);
    if (expired.length) throw new StaleAvatarReplyError(expired.map((m) => m.index));
  }
}
