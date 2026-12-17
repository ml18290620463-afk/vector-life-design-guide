import { getStoredJson, setStoredJson } from '../../../services/browserStorage';
import { CONFIG, STORAGE_KEYS } from '../constants/config';
import type { NowRecord } from '../types/now';

const readStoredAnchors = (): string[] => {
  const parsed = getStoredJson<unknown>(STORAGE_KEYS.customAnchors);
  return Array.isArray(parsed) ? parsed.filter((item) => typeof item === 'string') : [];
};

export const writeCustomAnchors = (anchors: string[]): boolean =>
  setStoredJson(STORAGE_KEYS.customAnchors, anchors);

// Backups and account snapshots store a string array. Unqualified legacy tags belong
// to both groups until the user explicitly removes them from one group.
export type AnchorGroups = Record<'mood' | 'event', string[]>;
const groupPrefix = 'vector:tag:v1:';
export const readAnchorGroups = (): AnchorGroups => {
  const groups: AnchorGroups = { mood: [], event: [] };
  for (const item of readStoredAnchors()) {
    const match = /^vector:tag:v1:(mood|event):(.+)$/u.exec(item);
    const tag = match?.[2] ?? item;
    for (const group of ['mood', 'event'] as const) {
      if ((!match || match[1] === group) && !groups[group].includes(tag)) groups[group].push(tag);
    }
  }
  return groups;
};

export const readCustomAnchors = (): string[] => {
  const { mood, event } = readAnchorGroups();
  return [...new Set([...mood, ...event])];
};

export const writeAnchorGroups = ({ mood, event }: AnchorGroups): boolean =>
  writeCustomAnchors([
    ...mood.map((tag) => (event.includes(tag) ? tag : groupPrefix + 'mood:' + tag)),
    ...event.filter((tag) => !mood.includes(tag)).map((tag) => groupPrefix + 'event:' + tag),
  ]);

export const queuePendingRecord = (record: Omit<NowRecord, 'id' | 'sync_status'>): boolean => {
  if (!CONFIG.ENABLE_OFFLINE_QUEUE) return false;
  const parsed = getStoredJson<unknown>(STORAGE_KEYS.pendingRecords);
  const pending = Array.isArray(parsed) ? parsed : [];
  return setStoredJson(STORAGE_KEYS.pendingRecords, [...pending, record]);
};
