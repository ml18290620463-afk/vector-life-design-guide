import { beforeEach, expect, it } from 'vitest';
import { clear, set } from 'idb-keyval';
import { useAppStore } from '../stores/appStore';
import { createEmptyDraft } from '../features/now/state/nowRules';
import { DiaryStorageKeys as K } from './diaryStorage';
import {
  deleteMediaBlobs,
  getMediaBlob,
  listMediaBlobRecords,
  putMediaBlob,
  replaceAllMediaBlobRecords,
} from './mediaBlobService';
import { saveNowDraft } from './nowDraftRepository';
import { SecurityService } from './securityService';
import { changeFutureProtection } from './vaultTransaction';
import {
  drillVaultBackupRestore,
  exportVaultBackup,
  exportVaultBackupFile,
  importVaultBackup,
  type VaultBackup,
} from './vaultBackup';
import { decryptVaultBackupFile, isEncryptedVaultBackup } from './vaultBackupFile';

const password = 'backup-media-test-password';
beforeEach(async () => {
  await clear();
  localStorage.clear();
  await replaceAllMediaBlobRecords([]);
  useAppStore.setState({ masterPassword: null, isUnlocked: true });
});

it(
  'exports referenced entry and draft media inside the encrypted backup',
  { timeout: 20000 },
  async () => {
    const salt = 'backup-media-salt';
    await changeFutureProtection(
      password,
      await SecurityService.hashPassword(password, salt),
      salt,
    );
    useAppStore.setState({ masterPassword: password, isUnlocked: true });
    await putMediaBlob('entry-media', new Blob(['entry bytes'], { type: 'image/png' }));
    await putMediaBlob('draft-media', new Blob(['draft bytes'], { type: 'video/mp4' }));
    await putMediaBlob('unused', new Blob(['unused bytes']));
    await set(K.entries, [
      {
        id: 'e1',
        title: 'entry',
        content: 'text',
        tags: [],
        createdAt: 1,
        isLocked: false,
        nowMaterials: [{ id: 'm1', type: 'image', blobId: 'entry-media', sort_order: 0 }],
      },
    ]);
    await saveNowDraft(
      {
        ...createEmptyDraft(),
        materials: [{ id: 'm2', type: 'video', url: '', blobId: 'draft-media', sort_order: 0 }],
      } as never,
      0,
    );
    const file = await exportVaultBackupFile('test');
    expect(isEncryptedVaultBackup(file)).toBe(true);
    expect(JSON.stringify(file)).not.toContain('entry bytes');
    if (!isEncryptedVaultBackup(file)) throw new Error('Expected encrypted backup');
    const backup = (await decryptVaultBackupFile(file, password)) as {
      mediaBlobs: {
        version: number;
        items: Record<string, { mimeType: string; size: number; base64: string }>;
      };
    };
    expect(backup.mediaBlobs.version).toBe(1);
    expect(Object.keys(backup.mediaBlobs.items).sort()).toEqual(['draft-media', 'entry-media']);
    expect(backup.mediaBlobs.items['entry-media']).toEqual({
      mimeType: 'image/png',
      size: 11,
      base64: btoa('entry bytes'),
    });
    expect(backup.mediaBlobs.items['draft-media'].base64).toBe(btoa('draft bytes'));
  },
);

it('preserves legacy inline and linked media without adding a media block', async () => {
  const nowMaterials = [
    { id: 'm1', type: 'image', url: 'data:image/png;base64,aGVsbG8=', sort_order: 0 },
    { id: 'm2', type: 'link', url: 'https://example.com', sort_order: 1 },
  ];
  await set(K.entries, [
    {
      id: 'e1',
      title: 'entry',
      content: 'text',
      tags: [],
      createdAt: 1,
      isLocked: false,
      nowMaterials,
    },
  ]);
  const backup = await exportVaultBackup('test');
  expect(backup.mediaBlobs).toBeUndefined();
  expect(backup.entries[0].nowMaterials).toEqual(nowMaterials);
});

it('exports and restores unprotected blob media without a session password', async () => {
  useAppStore.setState({ masterPassword: null, isUnlocked: false });
  await putMediaBlob('plain', new Blob(['plain image'], { type: 'image/png' }));
  await set(K.entries, [
    {
      id: 'plain-entry',
      title: 'entry',
      content: 'text',
      tags: [],
      createdAt: 1,
      isLocked: false,
      nowMaterials: [{ id: 'm', type: 'image', blobId: 'plain', url: '', sort_order: 0 }],
    },
  ]);
  const backup = await exportVaultBackup('test');
  await replaceAllMediaBlobRecords([]);
  await importVaultBackup(backup, 'replace');
  expect(await (await getMediaBlob('plain'))?.text()).toBe('plain image');
  expect((await listMediaBlobRecords())[0].encryption).toBeUndefined();
});

it('rejects export when referenced media cannot be found', { timeout: 20000 }, async () => {
  const salt = 'backup-media-salt';
  await changeFutureProtection(password, await SecurityService.hashPassword(password, salt), salt);
  useAppStore.setState({ masterPassword: password, isUnlocked: true });
  await set(K.entries, [
    {
      id: 'e1',
      title: 'entry',
      content: 'text',
      tags: [],
      createdAt: 1,
      isLocked: false,
      nowMaterials: [{ id: 'm1', type: 'image', blobId: 'missing', sort_order: 0 }],
    },
  ]);
  await expect(exportVaultBackupFile('test')).rejects.toThrow('备份媒体无法读取');
});

it(
  'restores exported media and removes obsolete media on replace',
  { timeout: 30000 },
  async () => {
    const salt = 'media-restore-salt';
    await changeFutureProtection(
      password,
      await SecurityService.hashPassword(password, salt),
      salt,
    );
    useAppStore.setState({ masterPassword: password, isUnlocked: true });
    await putMediaBlob('photo', new Blob(['original'], { type: 'image/png' }));
    await set(K.entries, [
      {
        id: 'e1',
        title: 'entry',
        content: 'text',
        tags: [],
        createdAt: 1,
        isLocked: false,
        nowMaterials: [{ id: 'm1', type: 'image', url: '', blobId: 'photo', sort_order: 0 }],
      },
    ]);
    const file = await exportVaultBackupFile('test');
    if (!isEncryptedVaultBackup(file)) throw new Error('Expected encrypted backup');
    const backup = (await decryptVaultBackupFile(file, password)) as VaultBackup;
    await putMediaBlob('photo', new Blob(['changed']));
    await putMediaBlob('orphan', new Blob(['old']));
    await importVaultBackup(backup, 'replace', undefined, password);
    expect(await (await getMediaBlob('photo'))?.text()).toBe('original');
    expect(await getMediaBlob('orphan')).toBeUndefined();
  },
);

it(
  'rejects missing or damaged media before modifying either database',
  { timeout: 30000 },
  async () => {
    const salt = 'media-restore-salt';
    await changeFutureProtection(
      password,
      await SecurityService.hashPassword(password, salt),
      salt,
    );
    useAppStore.setState({ masterPassword: password, isUnlocked: true });
    await putMediaBlob('photo', new Blob(['original']));
    await set(K.entries, [
      {
        id: 'e1',
        title: 'entry',
        content: 'text',
        tags: [],
        createdAt: 1,
        isLocked: false,
        nowMaterials: [{ id: 'm1', type: 'image', url: '', blobId: 'photo', sort_order: 0 }],
      },
    ]);
    const file = await exportVaultBackupFile('test');
    if (!isEncryptedVaultBackup(file)) throw new Error('Expected encrypted backup');
    const backup = (await decryptVaultBackupFile(file, password)) as VaultBackup;
    const before = await listMediaBlobRecords();
    delete backup.mediaBlobs;
    await expect(importVaultBackup(backup, 'replace', undefined, password)).rejects.toThrow('媒体');
    expect(await listMediaBlobRecords()).toEqual(before);
    expect(await (await getMediaBlob('photo'))?.text()).toBe('original');
  },
);

it(
  'rolls media back if the main restore rejects a conflicting draft',
  { timeout: 30000 },
  async () => {
    const salt = 'media-restore-salt';
    await changeFutureProtection(
      password,
      await SecurityService.hashPassword(password, salt),
      salt,
    );
    useAppStore.setState({ masterPassword: password, isUnlocked: true });
    await putMediaBlob('photo', new Blob(['backup']));
    await saveNowDraft(
      {
        ...createEmptyDraft(),
        text: 'backup draft',
        materials: [{ id: 'm1', type: 'image', url: '', blobId: 'photo', sort_order: 0 }],
      } as never,
      0,
    );
    const file = await exportVaultBackupFile('test');
    if (!isEncryptedVaultBackup(file)) throw new Error('Expected encrypted backup');
    const backup = (await decryptVaultBackupFile(file, password)) as VaultBackup;
    await deleteMediaBlobs(['photo']);
    await putMediaBlob('other', new Blob(['current']));
    await saveNowDraft({ ...createEmptyDraft(), text: 'current draft' }, 1);
    const before = await listMediaBlobRecords();
    await expect(importVaultBackup(backup, 'merge', undefined, password)).rejects.toThrow('草稿');
    expect(await listMediaBlobRecords()).toEqual(before);
    expect(await (await getMediaBlob('other'))?.text()).toBe('current');
  },
);

it('imports a legacy inline data URL without a media block', async () => {
  const nowMaterials = [
    { id: 'm1', type: 'image', url: 'data:image/png;base64,aGVsbG8=', sort_order: 0 },
  ];
  await set(K.entries, [
    {
      id: 'e1',
      title: 'entry',
      content: 'text',
      tags: [],
      createdAt: 1,
      isLocked: false,
      nowMaterials,
    },
  ]);
  const backup = await exportVaultBackup('test');
  await clear();
  await importVaultBackup(backup, 'replace');
  expect((await exportVaultBackup('test')).entries[0].nowMaterials).toEqual(nowMaterials);
});

it.each(['merge', 'replace'] as const)(
  'preserves unrelated uploads when %s is rolled back',
  async (mode) => {
    const { stageBackupMediaRestore, rollbackBackupMediaRestore } =
      await import('./vaultBackupMedia');
    await putMediaBlob('old', new Blob(['before']));
    const undo = await stageBackupMediaRestore(
      new Map([['incoming', new Blob(['restore'])]]),
      mode,
      () => {},
    );
    await putMediaBlob('concurrent', new Blob(['new upload']));
    await rollbackBackupMediaRestore(undo, new Error('simulated commit failure'));
    expect(await (await getMediaBlob('concurrent'))?.text()).toBe('new upload');
    expect(await (await getMediaBlob('old'))?.text()).toBe('before');
    expect(await getMediaBlob('incoming')).toBeUndefined();
  },
);

it('rejects a stale replacement before removing an attachment whose draft has not saved yet', async () => {
  const backup = await exportVaultBackup('upload-race');
  const preview = await drillVaultBackupRestore(backup, 'replace');
  await putMediaBlob('in-flight', new Blob(['new upload']));
  await expect(
    importVaultBackup(backup, 'replace', undefined, undefined, {
      checkedState: preview.checkedState,
      confirmResurrection: false,
    }),
  ).rejects.toThrow('重新检查');
  expect(await (await getMediaBlob('in-flight'))?.text()).toBe('new upload');
});

it('does not overwrite a reused attachment ID during rollback', async () => {
  const { stageBackupMediaRestore, rollbackBackupMediaRestore } =
    await import('./vaultBackupMedia');
  const undo = await stageBackupMediaRestore(
    new Map([['same', new Blob(['a'])]]),
    'replace',
    () => {},
  );
  await putMediaBlob('same', new Blob(['b']));
  await rollbackBackupMediaRestore(undo, new Error('simulated commit failure'));
  expect(await (await getMediaBlob('same'))?.text()).toBe('b');
});
