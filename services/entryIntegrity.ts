import { activeSpace } from './spaceSession';
import type { DiaryEntry } from '../types';
import { sanitizeDiaryEntry } from './diaryDataRead';
import { preparedVaultTransaction } from './vaultTransaction';
import { SecurityService } from './securityService';
import { get } from './accountIdb';
import {
  DELETION_TOMBSTONES_KEY,
  hashDeletedId,
  mergeDeletionTombstones,
  readDeletionTombstones,
} from './deletionTombstone';

/** Normal updates may change organization and derived links, never recorded evidence. */
export function assertEntryUnchanged(previous: DiaryEntry, next: DiaryEntry) {
  const fields = [
    'title',
    'content',
    'createdAt',
    'tags',
    'attachment',
    'nowMaterials',
    'supplements',
  ] as const;
  const before = sanitizeDiaryEntry(previous);
  const after = sanitizeDiaryEntry(next);
  if (fields.some((field) => JSON.stringify(before[field]) !== JSON.stringify(after[field])))
    throw new Error('历史记录不可修改，请使用补充');
}

// A broadcast is only a UI hint. A suspended tab can miss it and propose an
// old grant, including for supplements that were not on screen at the time.
export class EntryConsentConflict extends Error {
  constructor() {
    super('这条记录已更新，请重新确认可见范围。');
  }
}

export function assertCurrentEntryGrant(entry: DiaryEntry, shown: DiaryEntry | undefined) {
  const supplements = entry.supplements ?? [];
  if (
    !shown ||
    shown.id !== entry.id ||
    shown.createdAt !== entry.createdAt ||
    (shown.aiVisibility === 'allowed') !== (entry.aiVisibility === 'allowed') ||
    shown.aiConsentAt !== entry.aiConsentAt ||
    (shown.supplements?.length ?? 0) !== supplements.length ||
    supplements.some((item, i) => item.id !== shown.supplements?.[i]?.id)
  )
    throw new EntryConsentConflict();
}

export async function appendEntrySupplement(
  keys: { entries: string; backup: string },
  entryId: string,
  content: string,
  supplementId: string,
  password?: string | null,
  aiVisibility: 'private' | 'allowed' = 'private',
  shown?: DiaryEntry,
) {
  const text = content.trim();
  if (!text || !supplementId) throw new Error('请填写补充内容');
  const current = ((await get<DiaryEntry[]>(keys.entries)) ?? []).find(
    (item) => item.id === entryId,
  );
  if (!current) throw new Error('记录已不存在');
  if (current.isEncrypted && password) {
    try {
      await SecurityService.decrypt(current.content, password);
    } catch {
      throw new Error('密令不正确，无法补充记录');
    }
  }
  const encrypted = Boolean(password) && !activeSpace();
  const storedContent = encrypted ? await SecurityService.encrypt(text, password!) : text;
  const revoking = current.aiVisibility === 'allowed' && aiVisibility === 'private';
  const entityIdHash = revoking ? await hashDeletedId(entryId) : null;
  const transactionKeys = [keys.entries, keys.backup];
  if (entityIdHash) transactionKeys.push(DELETION_TOMBSTONES_KEY);
  return preparedVaultTransaction(transactionKeys, async (values) => {
    const entries = (values[keys.entries] as DiaryEntry[] | undefined) ?? [];
    const entry = entries.find((item) => item.id === entryId);
    if (!entry) throw new Error('记录已不存在');
    if (
      entry.isLocked ||
      (entry.unlockAt && entry.unlockAt > Date.now()) ||
      (entry.isEncrypted && !password)
    )
      throw new Error('请先解锁记录');
    const existing = entry.supplements?.find((item) => item.id === supplementId);
    if (existing) {
      const priorText = existing.isEncrypted
        ? await SecurityService.decrypt(existing.content, password!)
        : existing.content;
      if (priorText !== text) throw new Error('补充已保存，请重新打开后继续补充');
      return entries;
    }
    if (aiVisibility === 'allowed') assertCurrentEntryGrant(entry, shown);
    if ((entry.aiVisibility === 'allowed') !== (current.aiVisibility === 'allowed'))
      throw new EntryConsentConflict();
    const consentAt = Math.max(Date.now(), (entry.aiConsentAt ?? 0) + 1);
    if (entityIdHash) {
      values[DELETION_TOMBSTONES_KEY] = mergeDeletionTombstones(
        readDeletionTombstones(values[DELETION_TOMBSTONES_KEY]),
        [
          {
            entityIdHash,
            entityKind: 'source_record',
            opType: 'ai_revoked',
            occurredAt: new Date(consentAt).toISOString(),
            schemaVersion: 1,
          },
        ],
      );
    }
    const next = entries.map((item) =>
      item.id === entryId
        ? {
            ...item,
            aiVisibility,
            aiConsentAt: consentAt,
            supplements: [
              ...(item.supplements ?? []),
              {
                id: supplementId,
                content: storedContent,
                createdAt: Date.now(),
                isEncrypted: encrypted,
              },
            ],
          }
        : item,
    );
    values[keys.entries] = next;
    values[keys.backup] = next;
    return next;
  });
}
