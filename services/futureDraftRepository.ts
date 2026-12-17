import { privateKeyTransaction } from './vaultTransaction';
import { FUTURE_DRAFT_KEY } from './privateDraftKey';

export interface FutureDraft {
  fields: Record<string, string>;
  updatedAt: number;
}
export interface FutureDraftSnapshot {
  revision: number;
  drafts: Record<string, FutureDraft>;
}
export function normalizeFutureDrafts(value: unknown): Record<string, FutureDraft> {
  if (value === undefined) return {};
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('规划草稿格式无效');
  for (const [key, draft] of Object.entries(value)) {
    const d = draft as FutureDraft;
    if (
      !/^(?:(?:vision|goal|action):|v2:(?:direction|step|advance|obstacle|progress):)[^\s]+$/.test(
        key,
      ) ||
      !d ||
      !Number.isFinite(d.updatedAt) ||
      !d.fields ||
      typeof d.fields !== 'object' ||
      Array.isArray(d.fields) ||
      Object.values(d.fields).some((v) => typeof v !== 'string')
    )
      throw new Error('规划草稿格式无效');
  }
  return value as Record<string, FutureDraft>;
}
// Run inside the same vault transaction as the direction and its events.
export function removeDirectionDrafts(
  values: Record<string, unknown>,
  id: string,
  eventIds: string[],
) {
  const row = values[FUTURE_DRAFT_KEY] as FutureDraftSnapshot | undefined;
  const drafts = { ...normalizeFutureDrafts(row?.drafts) };
  const keys = new Set(
    ['direction', 'step', 'advance', 'obstacle'].map((kind) => `v2:${kind}:${id}`),
  );
  for (const eventId of eventIds) {
    keys.add(`v2:advance:note:${eventId}`);
    keys.add(`v2:advance:effect:${eventId}`);
    keys.add(`v2:step:${id}:${eventId}`);
  }
  const prefix = `v2:step:${id}:`;
  for (const key of Object.keys(drafts)) {
    if (
      keys.has(key) ||
      (key.startsWith(prefix) && /^(?:new|[0-9]+)$/.test(key.slice(prefix.length)))
    )
      delete drafts[key];
  }
  for (const d of Object.values(drafts)) delete d.fields['link:' + id];
  // Invalidate edits queued in a second tab, even if its first write is still pending.
  values[FUTURE_DRAFT_KEY] = { revision: (row?.revision ?? 0) + 1, drafts };
}

export async function loadFutureDrafts() {
  const { output, encrypted } = await privateKeyTransaction(
    FUTURE_DRAFT_KEY,
    (v) => {
      const row = v[FUTURE_DRAFT_KEY] as FutureDraftSnapshot | undefined;
      if (row && (!Number.isInteger(row.revision) || row.revision < 0))
        throw new Error('规划草稿版本无效');
      return { revision: row?.revision ?? 0, drafts: normalizeFutureDrafts(row?.drafts) };
    },
    true,
  );
  return { ...output, encrypted };
}
export async function saveFutureDraft(key: string, draft: FutureDraft | null, revision: number) {
  const { output, encrypted } = await privateKeyTransaction(FUTURE_DRAFT_KEY, (v) => {
    const current = v[FUTURE_DRAFT_KEY] as FutureDraftSnapshot | undefined;
    if ((current?.revision ?? 0) !== revision)
      throw new Error('其他页面已更新规划草稿；本页文字仍在，请复制后重新打开。');
    const drafts = { ...normalizeFutureDrafts(current?.drafts) };
    if (draft) drafts[key] = draft;
    else delete drafts[key];
    const next = { revision: revision + 1, drafts: normalizeFutureDrafts(drafts) };
    v[FUTURE_DRAFT_KEY] = next;
    return next;
  });
  return { ...output, encrypted };
}

export function removeProgressDrafts(
  values: Record<string, unknown>,
  item: import('../types/futureDirection').Progress,
) {
  const row = values[FUTURE_DRAFT_KEY] as FutureDraftSnapshot | undefined;
  const drafts = { ...normalizeFutureDrafts(row?.drafts) };
  delete drafts['v2:progress:' + item.id];
  delete drafts['v2:progress:compose:' + item.id];
  for (const n of item.notes) delete drafts['v2:advance:note:' + n.id];
  for (const d of Object.values(drafts)) delete d.fields['link:' + item.id];
  values[FUTURE_DRAFT_KEY] = { revision: (row?.revision ?? 0) + 1, drafts };
}
