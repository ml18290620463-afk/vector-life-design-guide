import {
  avatarMigrationCheckpointFrom,
  decodeAvatarMigrationCheckpoint,
} from './avatarOntologyMigrationCheckpoint';
import { AVATAR_MIGRATION_SNAPSHOT_KEY, AVATAR_MIGRATION_RESULT_KEY } from './avatarOntologyKey';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { clear, get, set } from 'idb-keyval';
import {
  getMaterialsStorageKey,
  getSelectedStarsStorageKey,
  DiaryStorageKeys as K,
} from './diaryStorage';
import { useAppStore } from '../stores/appStore';
import { SecurityService } from './securityService';
import { changeFutureProtection, BACKUP_RESTORE_JOB } from './vaultTransaction';
import {
  exportVaultBackup,
  exportVaultBackupFile,
  exportRecoverableVaultBackupFile,
  drillVaultBackupRestore,
  importVaultBackup,
  recoverBackupRestore,
  type VaultBackup,
} from './vaultBackup';
import {
  encryptVaultBackupFile,
  decryptVaultBackupFile,
  isEncryptedVaultBackup,
} from './vaultBackupFile';
import { saveNowDraft, loadNowDraft } from './nowDraftRepository';
import { createEmptyDraft } from '../features/now/state/nowRules';
import {
  saveDirection,
  adjustCurrentStep,
  completeCurrentStep,
  recordAdvance,
  recordObstacle,
  setDirectionStatus,
  readFutureSnapshot,
  saveArchiveDirection,
} from './futureRepository';

const password = '备份原密码-123';
const cache = 'vector:avatar:atomic-memories:v1';
beforeEach(async () => {
  await clear();
  localStorage.clear();
  useAppStore.setState({ masterPassword: null, isUnlocked: true });
});
afterEach(() => vi.restoreAllMocks());
async function protect(pwd = password) {
  const salt = 'backup-test-salt';
  await changeFutureProtection(pwd, await SecurityService.hashPassword(pwd, salt), salt);
  useAppStore.setState({ masterPassword: pwd, isUnlocked: true });
}
async function fixture() {
  await set(K.entries, [
    { id: 'e1', title: '记录', content: '私人经历', tags: [], createdAt: 1, isLocked: false },
  ]);
  await saveNowDraft({ ...createEmptyDraft(), text: '私人草稿' }, 0);
  const d = await saveDirection({ title: '改善沟通', aiVisibility: 'private' });
  await adjustCurrentStep(d.id, '先确认范围');
  localStorage.setItem(
    cache,
    JSON.stringify([{ id: 'memory', statement: '私人理解', status: 'confirmed' }]),
  );
  await protect();
  const entries = await get(K.entries);
  await set(
    K.entries,
    await Promise.all(
      entries.map(async (e: { content: string }) => ({
        ...e,
        content: await SecurityService.encrypt(e.content, password),
        isEncrypted: true,
      })),
    ),
  );
  const stored = await get(K.entries);
  stored[0].supplements = [
    {
      id: 's1',
      content: await SecurityService.encrypt('补充事实', password),
      isEncrypted: true,
      createdAt: 2,
    },
  ];
  await set(K.entries, stored);
  const file = await exportVaultBackupFile('test');
  if (!isEncryptedVaultBackup(file)) throw new Error('Expected encrypted file');
  return file;
}
it('restores all protected domains in an empty browser storage and repeated merge is idempotent', async () => {
  const file = await fixture();
  expect(JSON.stringify(file)).not.toMatch(/私人|entryCount|passwordHash/);
  const backup = (await decryptVaultBackupFile(file, password)) as VaultBackup;
  await clear();
  localStorage.clear();
  useAppStore.setState({ masterPassword: null, isUnlocked: true });
  const firstRestore = await importVaultBackup(backup, 'merge', undefined, password);
  expect(firstRestore.restored).toMatchObject({
    entries: 1,
    supplements: 1,
    hasDraft: true,
    directions: 1,
    events: 1,
    confirmedMemories: 0,
  });
  await importVaultBackup(backup, 'merge', undefined, password);
  expect(await get(K.entries)).toHaveLength(1);
  expect((await get(K.entries))[0].isEncrypted).toBe(true);
  expect(await SecurityService.decrypt((await get(K.entries))[0].content, password)).toBe(
    '私人经历',
  );
  expect((await loadNowDraft()).draft?.text).toBe('私人草稿');
  expect((await readFutureSnapshot()).state.directions).toHaveLength(1);
  expect((await readFutureSnapshot()).state.events).toHaveLength(1);
  expect(localStorage.getItem(cache)).toBeNull();
  const archive = await decodeAvatarMigrationCheckpoint(
    avatarMigrationCheckpointFrom({
      [AVATAR_MIGRATION_SNAPSHOT_KEY]: await get(AVATAR_MIGRATION_SNAPSHOT_KEY),
      [AVATAR_MIGRATION_RESULT_KEY]: await get(AVATAR_MIGRATION_RESULT_KEY),
    }),
    password,
  );
  expect(JSON.parse(archive.snapshot.raw.atoms!)).toEqual([
    { id: 'memory', statement: '私人理解', status: 'confirmed' },
  ]);
  expect(await get(BACKUP_RESTORE_JOB)).toBeUndefined();
  useAppStore.setState({ masterPassword: null, isUnlocked: false });
  await expect(loadNowDraft()).rejects.toThrow('解锁');
}, 30_000);
it('preserves a protected destination password while importing a differently encrypted file', async () => {
  const file = await fixture();
  const backup = (await decryptVaultBackupFile(file, password)) as VaultBackup;
  await clear();
  localStorage.clear();
  useAppStore.setState({ masterPassword: null, isUnlocked: true });
  await protect('本机密码-456');
  const hash = await get(K.passwordHash);
  await importVaultBackup(backup, 'merge', undefined, password);
  expect(await get(K.passwordHash)).toBe(hash);
  expect(
    await SecurityService.decrypt((await get(K.entries))[0].supplements[0].content, '本机密码-456'),
  ).toBe('补充事实');
  await importVaultBackup(backup, 'merge', undefined, password);
  expect((await get(K.entries))[0].supplements).toHaveLength(1);
  expect(await SecurityService.decrypt((await get(K.entries))[0].content, '本机密码-456')).toBe(
    '私人经历',
  );
}, 30_000);
it('rejects wrong passwords, damaged ciphertext, authenticated header changes and unsupported versions without writes', async () => {
  const file = await fixture();
  const before = await get(K.entries);
  await expect(decryptVaultBackupFile(file, 'wrong')).rejects.toThrow('未导入');
  await expect(decryptVaultBackupFile({ ...file, ciphertext: 'AAAA' }, password)).rejects.toThrow(
    '未导入',
  );
  await expect(
    decryptVaultBackupFile({ ...file, salt: btoa('1234567890123456') }, password),
  ).rejects.toThrow('未导入');
  await expect(
    decryptVaultBackupFile({ ...file, schemaVersion: 2 } as never, password),
  ).rejects.toThrow('不支持');
  expect(await get(K.entries)).toEqual(before);
}, 30_000);
it('rejects conflicting entry content atomically before replacing any destination domain', async () => {
  const file = await fixture();
  const backup = (await decryptVaultBackupFile(file, password)) as VaultBackup;
  backup.entries[0].content = '冲突内容';
  backup.vault.data.entries = backup.entries;
  const before = await get(K.entries),
    future = await get(K.future);
  await expect(importVaultBackup(backup, 'merge', undefined, password)).rejects.toThrow('编号冲突');
  expect(await get(K.entries)).toEqual(before);
  expect(await get(K.future)).toEqual(future);
  expect(await get(BACKUP_RESTORE_JOB)).toBeUndefined();
}, 30_000);
it('keeps an encrypted recovery job after local cache failure and retries only after unlock', async () => {
  const file = await fixture();
  const backup = (await decryptVaultBackupFile(file, password)) as VaultBackup;
  const original = localStorage.setItem.bind(localStorage);
  let failCache = true;
  vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
    if (key === 'user_custom_anchors' && failCache) throw new Error('disk full');
    return original(key, value);
  });
  await expect(importVaultBackup(backup, 'replace', undefined, password)).rejects.toThrow(
    '数据已导入',
  );
  const job = await get(BACKUP_RESTORE_JOB);
  expect(job.format).toBe('vector-private-v1');
  expect(JSON.stringify(job)).not.toContain('私人理解');
  failCache = false;
  useAppStore.setState({ isUnlocked: false, masterPassword: null });
  await recoverBackupRestore();
  expect(await get(BACKUP_RESTORE_JOB)).toEqual(job);
  useAppStore.setState({ isUnlocked: true, masterPassword: password });
  await recoverBackupRestore();
  expect(await get(BACKUP_RESTORE_JOB)).toBeUndefined();
  expect(await get(AVATAR_MIGRATION_SNAPSHOT_KEY)).toBeDefined();
  expect(JSON.stringify(await get(AVATAR_MIGRATION_SNAPSHOT_KEY))).not.toContain('私人理解');
}, 30_000);
it('boots a locked vault with no recovery job and blocks legacy plaintext export', async () => {
  await protect();
  useAppStore.setState({ isUnlocked: false, masterPassword: null });
  await expect(recoverBackupRestore()).resolves.toBeUndefined();
  await expect(exportVaultBackup('test')).rejects.toThrow('解锁');
});

it(
  'creates an explicit recoverable backup without changing a vault that has one unreadable record',
  { timeout: 20000 },
  async () => {
    await fixture();
    const entries = await get(K.entries);
    await set(K.entries, [...entries, { ...entries[0], id: 'broken', content: 'not-ciphertext' }]);
    await expect(exportVaultBackupFile('test')).rejects.toMatchObject({
      count: 1,
      message: expect.stringContaining('无法解密'),
    });
    const recovered = await exportRecoverableVaultBackupFile('test');
    const backup = (await decryptVaultBackupFile(recovered.file as never, password)) as VaultBackup;
    expect(recovered.skippedEntries).toEqual([{ id: 'broken', reason: expect.any(String) }]);
    expect(backup.entries.map((entry) => entry.id)).toEqual(['e1']);
    expect(await get(K.entries)).toHaveLength(2);
  },
);

it('runs a restore drill without writing the current vault', { timeout: 20000 }, async () => {
  const file = await fixture();
  const backup = (await decryptVaultBackupFile(file, password)) as VaultBackup;
  const before = await get(K.entries);
  const drill = await drillVaultBackupRestore(backup, 'merge', undefined, password);
  expect(drill.canRestore).toBe(true);
  expect(drill.totalAfter).toBe(1);
  expect(await get(K.entries)).toEqual(before);
  expect(await get(BACKUP_RESTORE_JOB)).toBeUndefined();
});

it('round-trips every backup domain, embedded media and complete linked future history', async () => {
  await fixture();
  const uid = 'roundtrip-user';
  const entries = await get(K.entries);
  entries[0].attachment = {
    type: 'image',
    data: 'data:image/png;base64,aGVsbG8=',
    name: '证据.png',
    mimeType: 'image/png',
  };
  entries[0].nowMaterials = [
    { id: 'media-1', type: 'image', url: 'data:image/png;base64,aGVsbG8=', sort_order: 0 },
  ];
  entries[0].supplements = [
    { id: 'supplement-1', content: '后来补充的经历', createdAt: 123456789 },
  ];
  await set(K.entries, entries);
  await set(K.principles, [{ id: 'p1', text: '先核对', derivedFromEntryIds: ['e1'] }]);
  await set(K.patternPrincipleLinks, [{ id: 'link1', principleId: 'p1', patternId: 'memory' }]);
  await set(K.guidingStars, ['诚实']);
  await set(K.containers, [{ id: 'container1', title: '沟通', entryIds: ['e1'] }]);
  await set(getMaterialsStorageKey(uid), [
    { id: 'material1', entryId: 'e1', data: 'data:audio/wav;base64,aGVsbG8=' },
  ]);
  await set(getSelectedStarsStorageKey(uid), ['诚实']);
  for (const [key, rows] of Object.entries({
    'vector:avatar:memory-relations:v1': [{ id: 'relation1', sourceId: 'memory', targetId: 'e1' }],
    'vector:avatar:memory-tags:v1': [{ name: '沟通' }],
    'vector:avatar:understandings:v1': [{ id: 'understanding1', sourceEntryIds: ['e1'] }],
    'vector:avatar:sessions:v1': [
      {
        id: 'session1',
        mode: 'general',
        context: { mode: 'general', source: 'global' },
        createdAt: 1,
        updatedAt: 1,
        references: [],
        messages: [
          {
            id: 'message1',
            role: 'user',
            type: 'text',
            content: '如何确认范围？',
            created_at: '2026-10-09T00:00:00.000Z',
          },
        ],
      },
    ],
    user_custom_anchors: ['耐心'],
  }))
    localStorage.setItem(key, JSON.stringify(rows));
  const d = await saveDirection({
    title: '探索一次',
    aiVisibility: 'private',
    sourceEntryIds: ['e1'],
  });
  await saveDirection({ ...d, title: '完成一次探索' });
  await adjustCurrentStep(d.id, '整理路线');
  await completeCurrentStep(d.id);
  await recordAdvance(d.id, '看过路线');
  await recordObstacle(d.id, '等待天气好转');
  await setDirectionStatus(d.id, 'completed');
  await saveArchiveDirection({
    proposalId: 'proposal1',
    kind: 'action',
    text: '再次核对',
    tags: [],
    sourceRefs: [{ source: 'entry', id: 'e1' }],
  });
  const file = await exportVaultBackupFile('test', uid);
  const before = (await decryptVaultBackupFile(
    file as Parameters<typeof decryptVaultBackupFile>[0],
    password,
  )) as VaultBackup;
  for (const key of ['directions', 'events'] as const)
    expect(before.vault.future[key].length, key).toBeGreaterThan(0);
  expect(Object.keys(before.vault.future.archiveOrigins!)).toHaveLength(1);
  await clear();
  localStorage.clear();
  useAppStore.setState({ masterPassword: null, isUnlocked: true });
  await protect('destination-password');
  await set(K.semanticEmbeddings, [{ id: 'stale' }]);
  await importVaultBackup(before, 'merge', uid, password);
  await importVaultBackup(before, 'merge', uid, password);
  const afterFile = await exportVaultBackupFile('test', uid);
  const after = (await decryptVaultBackupFile(
    afterFile as Parameters<typeof decryptVaultBackupFile>[0],
    'destination-password',
  )) as VaultBackup;
  expect(after.vault.data).toEqual(before.vault.data);
  expect(after.entries[0].createdAt).toBe(1);
  expect(after.entries[0].supplements).toEqual(
    entries[0].supplements.map((s) => ({ ...s, isEncrypted: false })),
  );
  expect(after.vault.caches).toEqual(before.vault.caches);
  expect(after.vault.draft).toEqual(before.vault.draft);
  expect({ ...after.vault.future, revision: 0 }).toEqual({ ...before.vault.future, revision: 0 });
  expect(await get(K.semanticEmbeddings)).toBeUndefined();
  expect((await get(K.entries))[0].content).not.toContain('私人经历');
}, 30_000);
it('rejects conflicting drafts without writes, and explicit replacement removes destination-only records', async () => {
  const file = await fixture();
  const backup = (await decryptVaultBackupFile(file, password)) as VaultBackup;
  const draft = await loadNowDraft();
  await saveNowDraft({ ...draft.draft!, text: '本机另一份草稿' }, draft.revision);
  const before = await get(K.entries);
  await expect(importVaultBackup(backup, 'merge', undefined, password)).rejects.toThrow('草稿');
  expect(await get(K.entries)).toEqual(before);
  expect((await loadNowDraft()).draft?.text).toBe('本机另一份草稿');
  await saveDirection({ title: '仅在本机', aiVisibility: 'private' });
  await importVaultBackup(backup, 'replace', undefined, password);
  expect((await loadNowDraft()).draft?.text).toBe('私人草稿');
  expect((await readFutureSnapshot()).state.directions.map((a) => a.title)).toEqual(['改善沟通']);
}, 30_000);

it('restores Past processing receipts and safely invalidates them on merge', async () => {
  const key = 'vector:past:processing:v1';
  const receipt = { id: 'e1', fingerprint: 'original', version: 1 };
  localStorage.setItem(key, JSON.stringify([receipt]));
  const backup = await exportVaultBackup('test');
  localStorage.setItem(key, JSON.stringify([{ ...receipt, fingerprint: 'edited' }]));
  await importVaultBackup(backup, 'replace');
  expect(JSON.parse(localStorage.getItem(key) || '[]')).toEqual([receipt]);
  localStorage.setItem(key, JSON.stringify([{ ...receipt, fingerprint: 'edited' }]));
  await importVaultBackup(backup, 'merge');
  expect(JSON.parse(localStorage.getItem(key) || '[]')).toEqual([]);
});

it('accepts older backups without Past processing receipts', async () => {
  const backup = await exportVaultBackup('test');
  delete backup.vault.caches['vector:past:processing:v1'];
  await importVaultBackup(backup, 'replace');
  expect(JSON.parse(localStorage.getItem('vector:past:processing:v1') || '[]')).toEqual([]);
});

it(
  'restores an encrypted v1 Future backup into two layers without exposing private history',
  { timeout: 20000 },
  async () => {
    const backup = await exportVaultBackup('legacy');
    const legacy = {
      schemaVersion: 1,
      revision: 3,
      visions: [
        {
          id: 'v',
          text: '私密愿景',
          status: 'active',
          revision: 1,
          aiVisibility: 'private',
          createdAt: 1,
          updatedAt: 1,
        },
      ],
      goals: [
        {
          id: 'g',
          title: '历史目标',
          visionId: 'v',
          status: 'active',
          aiVisibility: 'allowed',
          measurement: { kind: 'narrative' },
          tags: [],
          revision: 1,
          createdAt: 1,
          updatedAt: 2,
        },
      ],
      items: [],
      events: [
        {
          id: 'e',
          goalId: 'g',
          operationId: 'op',
          semanticKey: 'key',
          value: { kind: 'narrative', note: '完成准备' },
          occurredOn: '2026-11-01',
          sourceState: 'standalone',
          confirmedBy: 'user',
          status: 'valid',
          goalRevision: 1,
          createdAt: 2,
        },
      ],
      revisions: [],
      closures: [],
      receipts: [{ operationId: 'op', digest: 'digest', eventIds: ['e'], revision: 3 }],
    };
    const file = await encryptVaultBackupFile(
      { ...backup, vault: { ...backup.vault, future: legacy } },
      password,
    );
    expect(JSON.stringify(file)).not.toContain('私密愿景');
    const decoded = (await decryptVaultBackupFile(file, password)) as VaultBackup;
    await importVaultBackup(decoded, 'replace');
    const migrated = (await readFutureSnapshot()).state;
    expect(migrated.schemaVersion).toBe(2);
    expect(migrated.directions.map((d) => d.aiVisibility)).toEqual(['private', 'private']);
    expect(migrated.events).toMatchObject([{ kind: 'advance', content: '完成准备' }]);
    expect(migrated.legacyArchives?.[0].state).toEqual(legacy);
    await importVaultBackup(decoded, 'merge');
    expect((await readFutureSnapshot()).state.directions).toHaveLength(2);
    const current = await exportVaultBackup('new');
    current.vault.future.directions[0].title = '冲突副本';
    const before = await get(K.future);
    const drill = await drillVaultBackupRestore(current, 'merge');
    expect(drill.canRestore).toBe(false);
    expect(drill.conflicts).toEqual([expect.stringContaining('编号冲突')]);
    expect(await get(K.future)).toEqual(before);
    await expect(importVaultBackup(current, 'merge')).rejects.toThrow('编号冲突');
    expect(await get(K.future)).toEqual(before);
    expect(await get(BACKUP_RESTORE_JOB)).toBeUndefined();
  },
);
