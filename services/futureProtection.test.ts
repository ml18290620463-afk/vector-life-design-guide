import { beforeEach, expect, it, vi } from 'vitest';
import { clear, get, set } from 'idb-keyval';
import { useAppStore } from '../stores/appStore';
import { SecurityService } from './securityService';
import { DiaryStorageKeys as K } from './diaryStorage';
import { changeFutureProtection, initializeVaultWithDraft } from './vaultTransaction';
import { createEmptyDraft } from '../features/now/state/nowRules';
import { readFutureSnapshot, saveDirection, adjustCurrentStep } from './futureRepository';
import { decryptMediaBytes } from './mediaBlobCrypto';
import {
  getMediaBlob,
  listMediaBlobRecords,
  putMediaBlob,
  replaceAllMediaBlobRecords,
} from './mediaBlobService';

beforeEach(async () => {
  await clear();
  await replaceAllMediaBlobRecords([]);
  localStorage.clear();
  useAppStore.setState({ isUnlocked: false, masterPassword: null });
  vi.restoreAllMocks();
});

it('rotates encrypted media with the vault password', async () => {
  const original = await login();
  await putMediaBlob('media', new Blob(['private media'], { type: 'image/png' }));
  const next = 'Another-Test-Password2!';
  await changeFutureProtection(
    next,
    await SecurityService.hashPassword(next, 'next-salt'),
    'next-salt',
  );
  const [record] = await listMediaBlobRecords();
  await expect(decryptMediaBytes(record.encryption, original)).rejects.toThrow();
  useAppStore.setState({ masterPassword: next });
  expect(await (await getMediaBlob('media'))?.text()).toBe('private media');
});

it('encrypts existing unprotected media when protection is enabled and restores it when removed', async () => {
  await putMediaBlob('plain', new Blob(['original image'], { type: 'image/png' }));
  const password = 'Test-only-Password1!';
  const salt = 'new-protection';
  await changeFutureProtection(password, await SecurityService.hashPassword(password, salt), salt);
  const [encrypted] = await listMediaBlobRecords();
  expect(encrypted.encryption).toBeDefined();
  expect(encrypted.data).toBeUndefined();
  useAppStore.setState({ isUnlocked: true, masterPassword: password });
  expect(await (await getMediaBlob('plain'))?.text()).toBe('original image');
  await changeFutureProtection(null);
  useAppStore.setState({ isUnlocked: false, masterPassword: null });
  expect((await listMediaBlobRecords())[0].encryption).toBeUndefined();
  expect(await (await getMediaBlob('plain'))?.text()).toBe('original image');
});

it('encrypts existing media when first-run protection initializes a draft', async () => {
  await putMediaBlob('plain', new Blob(['image']));
  const password = 'Test-only-Password1!';
  const salt = 'first-run-media';
  await initializeVaultWithDraft(
    password,
    await SecurityService.hashPassword(password, salt),
    salt,
    createEmptyDraft(),
  );
  expect((await listMediaBlobRecords())[0].encryption).toBeDefined();
  useAppStore.setState({ isUnlocked: true, masterPassword: password });
  expect(await (await getMediaBlob('plain'))?.text()).toBe('image');
});

it('restores the original media ciphertext when the main vault rotation fails', async () => {
  const original = await login();
  await putMediaBlob('media', new Blob(['original media']));
  const snapshot = await listMediaBlobRecords();
  await set(K.future, { format: 'vector-private-v1', ciphertext: 'invalid ciphertext' });
  const hash = await get(K.passwordHash);
  const next = 'Another-Test-Password2!';
  await expect(
    changeFutureProtection(
      next,
      await SecurityService.hashPassword(next, 'next-salt'),
      'next-salt',
    ),
  ).rejects.toThrow();
  expect(await listMediaBlobRecords()).toEqual(snapshot);
  expect(await get(K.passwordHash)).toBe(hash);
  expect(new TextDecoder().decode(await decryptMediaBytes(snapshot[0].encryption, original))).toBe(
    'original media',
  );
  expect(await (await getMediaBlob('media'))?.text()).toBe('original media');
});

async function login(password = 'Test-only-Password1!') {
  const salt = 'test-salt';
  await set(K.passwordSalt, salt);
  await set(K.passwordHash, await SecurityService.hashPassword(password, salt));
  useAppStore.setState({ isUnlocked: true, masterPassword: password });
  return password;
}

it('uses one login for editable future and shared Now actions, without plaintext storage', async () => {
  const password = await login();
  const vision = await saveDirection({ title: '亲近山林', aiVisibility: 'private' });
  await saveDirection({ ...vision, title: '亲近自然' });
  await adjustCurrentStep(vision.id, '登山准备');
  expect((await readFutureSnapshot()).state.directions[0].title).toBe('亲近自然');
  for (const key of [K.future]) {
    expect(await get(key)).toMatchObject({ format: 'vector-private-v1' });
    expect(JSON.stringify(await get(key))).not.toMatch(/亲近|登山/);
  }
  useAppStore.setState({ isUnlocked: false });
  expect((await readFutureSnapshot()).protectedVault).toBe(true);
  await expect(saveDirection({ ...vision, title: '禁止写入' })).rejects.toThrow('解锁');
  useAppStore.setState({ isUnlocked: true, masterPassword: password });
  expect((await readFutureSnapshot()).state.directions[0].currentStep?.text).toBe('登山准备');
});

it('rotates and removes protection without losing future or action data', async () => {
  await login();
  const d = await saveDirection({ title: '健康生活', aiVisibility: 'private' });
  await adjustCurrentStep(d.id, '散步');
  const next = 'Another-Test-Password2!';
  await changeFutureProtection(
    next,
    await SecurityService.hashPassword(next, 'next-salt'),
    'next-salt',
  );
  useAppStore.setState({ masterPassword: next });
  expect((await readFutureSnapshot()).state.directions[0].title).toBe('健康生活');
  await changeFutureProtection(null);
  useAppStore.setState({ isUnlocked: false, masterPassword: null });
  expect((await readFutureSnapshot()).state.directions[0].currentStep?.text).toBe('散步');
  expect(await get(K.passwordHash)).toBeUndefined();
});

it('aborts if the user locks while encryption is pending', async () => {
  await login();
  const encrypt = SecurityService.encrypt.bind(SecurityService);
  vi.spyOn(SecurityService, 'encrypt').mockImplementation(async (...args) => {
    const result = await encrypt(...args);
    useAppStore.setState({ isUnlocked: false });
    return result;
  });
  await expect(saveDirection({ title: '不能保存', aiVisibility: 'private' })).rejects.toThrow(
    '解锁',
  );
  expect(await get(K.future)).toBeUndefined();
});
