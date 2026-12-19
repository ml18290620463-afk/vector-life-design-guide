import { afterEach, describe, expect, it } from 'vitest';
import { DiaryStorageKeys as K } from './diaryStorage';
import { coveredLegacyKeys, legacySpaceBackup } from './legacySpaceBackup';
import { sourceCredentials } from './spaceLegacy';
import { FUTURE_DRAFT_KEY, PRIVATE_DRAFT_KEY } from './privateDraftKey';
import { SecurityService } from './securityService';
import { createEmptyDraft } from '../features/now/state/nowRules';

const entry = {
  id: 'fixture',
  createdAt: 1234567890,
  title: '',
  content: '旧版本的记录',
  tags: [],
  aiVisibility: 'private',
};
const snapshot = (data: Record<string, unknown>, mirrors: Record<string, string> = {}) =>
  legacySpaceBackup({ data, mirrors }, 'old-synthetic-phrase', 'new-synthetic-phrase');

describe('read-only legacy snapshot for explicit import', () => {
  afterEach(() => localStorage.clear());

  it('does not fall back to the active journal or expose device credentials', async () => {
    localStorage.setItem(K.entries, JSON.stringify([{ ...entry, content: 'current' }]));
    localStorage.setItem(K.guidingStars, JSON.stringify(['current']));
    const data = {
      [K.backup]: [entry],
      [K.deviceKeypair]: { encryptedSecret: 'device-fixture' },
      [K.passwordHash]: 'legacy-auth-fixture',
      user_ai_key: 'model-fixture',
    };
    const saved = await snapshot(data);
    expect(saved.entries.map((e) => e.content)).toEqual([entry.content]);
    expect(saved.vault.data.guidingStars).toEqual([]);
    expect(JSON.stringify(saved)).not.toMatch(/device-fixture|legacy-auth-fixture|model-fixture/);
    expect(coveredLegacyKeys.has(K.deviceKeypair)).toBe(false);
    expect(coveredLegacyKeys.has('user_ai_key')).toBe(false);
    expect(localStorage.getItem(K.entries)).toContain('current');
  });

  it('uses the captured mirror only when the primary value is missing', async () => {
    const mirrors = { [K.entries]: JSON.stringify([entry]) };
    expect((await snapshot({}, mirrors)).entries).toEqual([entry]);
    expect((await snapshot({ [K.entries]: [] }, mirrors)).entries).toHaveLength(0);
    await expect(snapshot({ [K.entries]: {} }, mirrors)).rejects.toThrow('格式无效');
    await expect(snapshot({}, { [K.entries]: '{bad' })).rejects.toThrow('原件已保留');
  });

  it('preserves old plaintext records under earlier names without duplicating them', async () => {
    const snapshotEntry = { text: '早期的正文', createdAt: entry.createdAt };
    const saved = await snapshot({
      vector_data_guest: [snapshotEntry],
      diary_entries: [snapshotEntry],
    });
    expect(saved.entries).toHaveLength(1);
    expect(saved.entries[0].content).toBe(snapshotEntry.text);
    expect(saved.entries[0].id).toMatch(/^legacy:/);
  });

  it('keeps current and future drafts inside the backup only', async () => {
    const draft = { ...createEmptyDraft(), text: '草稿示例' };
    const drafts = { 'v2:direction:demo': { fields: { title: '定向草稿' }, updatedAt: 123 } };
    const saved = await snapshot({
      [PRIVATE_DRAFT_KEY]: { revision: 2, draft },
      [FUTURE_DRAFT_KEY]: { revision: 3, drafts },
    });
    expect(saved.vault.draft?.text).toEqual(draft.text);
    expect(saved.vault.futureDrafts).toEqual(drafts);
    expect(localStorage.length).toBe(0);
    await expect(snapshot({ [FUTURE_DRAFT_KEY]: { revision: 1 } })).rejects.toThrow('草稿');
  });

  it('opens supported old envelopes without rewriting the source', async () => {
    const payload = { revision: 1, draft: { ...createEmptyDraft(), text: '受保护草稿' } };
    const record = {
      format: 'vector-private-v1',
      ciphertext: await SecurityService.encrypt(JSON.stringify(payload), 'old-synthetic-phrase'),
    };
    const saved = await snapshot({ [PRIVATE_DRAFT_KEY]: record });
    expect(saved.vault.draft?.text).toBe(payload.draft.text);
    expect(JSON.stringify(record)).not.toContain(payload.draft.text);
  });

  it('refuses conflicting or incomplete protection metadata before import', () => {
    expect(() =>
      sourceCredentials({ [K.passwordHash]: 'original' }, { [K.passwordHash]: 'other' }),
    ).toThrow('不同版本');
    expect(() => sourceCredentials({ [K.passwordSalt]: 'orphan' }, {})).toThrow('不完整');
    expect(
      sourceCredentials(
        {},
        { 'vector_pwd_hash_local-user': 'h', 'vector_pwd_salt_local-user': 's' },
      ),
    ).toEqual({ hash: 'h', salt: 's' });
  });
});
