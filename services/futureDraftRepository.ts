import type { Principle } from '../types';
import { DiaryStorageKeys as K } from './diaryStorage';
import { currentPrinciples } from './principleRevision';
import { storedArray } from './vaultLegacyRead';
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
      !/^(?:(?:vision|goal|action):|v2:(?:direction|step|advance|obstacle|progress|reflection):)[^\s]+$/.test(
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
export class FutureDraftConflict extends Error {
  constructor(readonly sourceChanged = false) {
    super(
      sourceChanged
        ? '原则已变更，请先复制文字，再从沉淀重新打开。'
        : '其他页面已更新规划草稿，请先复制文字再重新打开。',
    );
  }
}

export async function saveFutureDraft(
  key: string,
  draft: FutureDraft | null,
  revision: number,
  guard?: { principleId?: string; previous?: FutureDraft | null },
) {
  const source = guard?.principleId;

  const { output, encrypted } = await privateKeyTransaction(
    FUTURE_DRAFT_KEY,
    (v) => {
      const current = v[FUTURE_DRAFT_KEY] as FutureDraftSnapshot | undefined;
      const drafts = { ...normalizeFutureDrafts(current?.drafts) };
      if (source && draft) {
        const principles = storedArray<Principle>(v[K.principles], K.principles) ?? [];
        if (!currentPrinciples(principles).some((p) => p.id === source))
          throw new FutureDraftConflict(true);
      }
      // Only new composers with an exact copy of their own previous draft may
      // rebase across unrelated writes. Existing items still require the global
      // revision so deletion in another tab can never recreate their drafts.
      if ((current?.revision ?? 0) !== revision) {
        const canRebase =
          source ||
          (key === 'v2:reflection:new' && !draft?.fields.sourceId) ||
          key === 'v2:direction:new' ||
          key === 'v2:progress:new';
        if (
          !canRebase ||
          guard?.previous === undefined ||
          JSON.stringify(drafts[key] ?? null) !== JSON.stringify(guard.previous)
        )
          throw new FutureDraftConflict();
      }
      if (draft) drafts[key] = draft;
      else delete drafts[key];
      const next = {
        revision: (current?.revision ?? 0) + 1,
        drafts: normalizeFutureDrafts(drafts),
      };
      v[FUTURE_DRAFT_KEY] = next;
      return next;
    },
    false,
    source && draft ? [K.principles] : [],
  );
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
  for (const n of item.notes) {
    delete drafts['v2:advance:note:' + n.id];
    delete drafts['v2:reflection:note:' + n.id];
  }
  for (const d of Object.values(drafts)) delete d.fields['link:' + item.id];
  values[FUTURE_DRAFT_KEY] = { revision: (row?.revision ?? 0) + 1, drafts };
}

// Only source-specific composers belong to a principle. Keep the ordinary
// "new" composer and edits to existing actions intact.
export function revisePrincipleDrafts(
  values: Record<string, unknown>,
  ids: Set<string>,
  successor?: string,
) {
  const row = values[FUTURE_DRAFT_KEY] as FutureDraftSnapshot | undefined;
  const drafts = { ...normalizeFutureDrafts(row?.drafts) };
  let changed = false;
  for (const id of ids) {
    if (drafts['v2:reflection:edit:' + id]) {
      delete drafts['v2:reflection:edit:' + id];
      changed = true;
    }
    for (const prefix of ['v2:progress:principle:', 'v2:direction:']) {
      if (prefix === 'v2:direction:' && id === 'new') continue;
      const key = prefix + id;
      if (!drafts[key]) continue;
      if (successor) {
        if (drafts[prefix + successor]) throw new Error('存在多份未保存的草稿，请先处理草稿');
        drafts[prefix + successor] = drafts[key];
      }
      changed = true;
      delete drafts[key];
    }
  }
  if (changed) values[FUTURE_DRAFT_KEY] = { revision: (row?.revision ?? 0) + 1, drafts };
}
