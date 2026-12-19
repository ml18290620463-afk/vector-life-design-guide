import { beforeEach, describe, expect, it } from 'vitest';
import { clear, get, set } from 'idb-keyval';
import { FUTURE_DRAFT_KEY } from './privateDraftKey';
import { SecurityService } from './securityService';
import { loadFutureDrafts, saveFutureDraft } from './futureDraftRepository';
import { useAppStore } from '../stores/appStore';
import { DiaryStorageKeys as K } from './diaryStorage';
import { exportVaultBackup, importVaultBackup } from './vaultBackup';
import {
  completeCurrentStep,
  deleteDirection,
  saveDirection,
  recordAdvance,
} from './futureRepository';
import { wipeVault } from './vaultWipe';

beforeEach(async () => {
  localStorage.clear();
  await clear();
  useAppStore.setState({ masterPassword: null, isUnlocked: true });
});
const draft = (title = '阅读第一章') => ({
  fields: { title, aiVisibility: 'private' },
  updatedAt: 100,
});
describe('future draft durability', () => {
  it('reports the actual stored envelope on save and restore, including a legacy plaintext row', async () => {
    const key = 'v2:direction:new';
    const plain = await saveFutureDraft(key, draft(), 0);
    expect(plain.encrypted).toBe(false);
    expect(await get(FUTURE_DRAFT_KEY)).toEqual({ drafts: plain.drafts, revision: 1 });
    const masterPassword = 'test-vault-password';
    const salt = btoa('test-vault-salt-1234');
    await set(K.passwordSalt, salt);
    await set(K.passwordHash, await SecurityService.hashPassword(masterPassword, salt));
    useAppStore.setState({ masterPassword });
    expect((await loadFutureDrafts()).encrypted).toBe(false);

    const saved = await saveFutureDraft(key, draft('加密测试内容'), 1);
    expect(saved.encrypted).toBe(true);
    const stored = await get(FUTURE_DRAFT_KEY);
    expect(stored).toMatchObject({ format: 'vector-private-v1', ciphertext: expect.any(String) });
    expect(JSON.stringify(stored)).not.toContain('加密测试内容');
    expect(await loadFutureDrafts()).toEqual(saved);
    useAppStore.setState({ masterPassword: null, isUnlocked: false });
    await expect(saveFutureDraft(key, draft(), 2)).rejects.toThrow('解锁');
    await expect(loadFutureDrafts()).rejects.toThrow('解锁');
    expect(await get(FUTURE_DRAFT_KEY)).toEqual(stored);
  });
  it('retains distinct forms and rejects stale writes after cleanup', async () => {
    await saveFutureDraft('v2:direction:new', draft(), 0);
    await saveFutureDraft('v2:obstacle:d1', draft('完成阅读'), 1);
    await saveFutureDraft('v2:direction:new', null, 2);
    await expect(saveFutureDraft('v2:direction:new', draft(), 1)).rejects.toThrow('其他页面');
    const snapshot = await loadFutureDrafts();
    expect(snapshot.drafts['v2:obstacle:d1'].fields.title).toBe('完成阅读');
    expect(snapshot.drafts['v2:direction:new']).toBeUndefined();
  });
  it('deletes only drafts linked to the removed direction and rejects stale writes', async () => {
    const d = await saveDirection({ title: '读书', nextStep: '读第一章', aiVisibility: 'private' });
    const note = await recordAdvance(d.id, '读了两页');
    const done = await completeCurrentStep(d.id);
    const keep = [
      'v2:direction:new',
      `v2:step:${d.id}-other:new`,
      `v2:advance:note:${note.id}-other`,
    ];
    const remove = [
      `v2:direction:${d.id}`,
      `v2:step:${d.id}:new`,
      `v2:step:${d.id}:${d.currentStep!.updatedAt}`,
      `v2:step:${d.id}:${done.id}`,
      `v2:advance:note:${note.id}`,
      `v2:advance:effect:${done.id}`,
      `v2:step:${d.id}`,
      `v2:obstacle:${d.id}`,
      `v2:advance:${d.id}`,
    ];
    const keys = [...keep, ...remove];
    await set(FUTURE_DRAFT_KEY, {
      revision: 1,
      drafts: Object.fromEntries(keys.map((key) => [key, draft()])),
    });
    await deleteDirection(d.id);
    expect(Object.keys((await loadFutureDrafts()).drafts)).toEqual(keep);
    await expect(saveFutureDraft(remove[0], draft(), 1)).rejects.toThrow('其他页面');
  });
  it('round trips backups and refuses a conflicting merge', async () => {
    await saveFutureDraft('v2:direction:new', draft(), 0);
    const backup = await exportVaultBackup('test');
    await saveFutureDraft('v2:direction:new', draft('新的草稿'), 1);
    await expect(importVaultBackup(backup, 'merge')).rejects.toThrow();
    expect((await loadFutureDrafts()).drafts['v2:direction:new'].fields.title).toBe('新的草稿');
    await importVaultBackup(backup, 'replace');
    expect((await loadFutureDrafts()).drafts['v2:direction:new'].fields.title).toBe('阅读第一章');
    await expect(saveFutureDraft('v2:direction:new', draft(), 2)).rejects.toThrow('其他页面');
  });
  it('refuses access while locked', async () => {
    await set(K.passwordHash, 'protected');
    useAppStore.setState({ isUnlocked: false });
    await expect(loadFutureDrafts()).rejects.toThrow('解锁');
  });
  it('wipes drafts and advisory backup metadata together', async () => {
    await saveFutureDraft('v2:direction:new', draft(), 0);
    localStorage.setItem('vector:backup-status:v1:local', '{"generatedAt":100}');
    await wipeVault();
    expect((await loadFutureDrafts()).drafts).toEqual({});
    expect(localStorage.getItem('vector:backup-status:v1:local')).toBeNull();
  });
});

it('lets independent new composers rebase without overwriting a conflicting draft', async () => {
  const progress = 'v2:progress:new';
  const direction = 'v2:direction:new';
  const first = await saveFutureDraft(progress, draft('推进'), 0, { previous: null });
  const second = await saveFutureDraft(direction, draft('定向'), 0, { previous: null });
  expect(second.revision).toBe(2);
  expect(second.drafts[progress]).toEqual(first.drafts[progress]);
  const third = await saveFutureDraft(progress, draft('新推进'), first.revision, {
    previous: first.drafts[progress],
  });
  expect(third.drafts[direction]).toEqual(second.drafts[direction]);
  await expect(
    saveFutureDraft(progress, null, first.revision, { previous: first.drafts[progress] }),
  ).rejects.toThrow('其他页面');
  expect((await loadFutureDrafts()).drafts[progress]).toEqual(draft('新推进'));
});

it('cannot write a queued draft after the source was deleted or superseded', async () => {
  const id = 'origin';
  const key = 'v2:progress:principle:' + id;
  await set(K.principles, [
    { id },
    { id: 'revision', supersedesPrincipleId: id, revisionKind: 'correction' },
  ]);
  await expect(
    saveFutureDraft(key, draft(), 0, { principleId: id, previous: null }),
  ).rejects.toThrow('原则已变更');
  await set(K.principles, []);
  await expect(
    saveFutureDraft(key, draft(), 0, { principleId: id, previous: null }),
  ).rejects.toThrow('原则已变更');
  expect(await get(FUTURE_DRAFT_KEY)).toBeUndefined();
});
