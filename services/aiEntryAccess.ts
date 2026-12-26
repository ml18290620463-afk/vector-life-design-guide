import type { DiaryEntry } from '../types';

/** Pure access predicate shared by server rules and browser privacy snapshots. */
export const canAIReadEntry = (entry: DiaryEntry, now = Date.now()) =>
  entry.aiVisibility === 'allowed' &&
  !entry.isSample &&
  !entry.isLocked &&
  !entry.isEncrypted &&
  (!entry.unlockAt || entry.unlockAt <= now);

// A supplement inherits access, but belongs to its own calendar day.
export function entryEvidenceInRange(
  entry: DiaryEntry,
  now: number,
  range?: { start: number; end: number } | null,
) {
  if (!canAIReadEntry(entry, now) || !Number.isFinite(entry.createdAt) || entry.createdAt > now)
    return null;
  const includes = (date: number) =>
    Number.isFinite(date) && date <= now && (!range || (date >= range.start && date < range.end));
  const supplements = entry.supplements?.filter((s) => !s.isEncrypted && includes(s.createdAt));
  if (includes(entry.createdAt)) return { ...entry, supplements };
  if (!supplements?.length) return null;
  return { ...entry, title: '', content: '', tags: [], reflection: undefined, supplements };
}
