import { afterEach, describe, expect, it } from 'vitest';
import { createStore, get, clear, set } from 'idb-keyval';
import {
  createSpaceSlots,
  generateRecoveryKey,
  passphraseIssue,
  rotateSpaceSlots,
  unlockSpaceKeys,
  validPassphrase,
  validateSlots,
} from './spaceKeys';
import { endSpace, spaceDatabase, beginSpace, spaceLocked } from './spaceSession';
import { activateSpace, openSpace, prepareSpace, readDirectory } from './spaceDirectory';
import { get as read, set as save } from './accountIdb';
import { accountLocalStorage, accountSessionStorage } from './accountScope';
import { encryptVaultBackupFile, openBackupFile } from './vaultBackupFile';
import { DiaryStorageKeys as K } from './diaryStorage';
import { rawVaultTransaction } from './vaultTransaction';

const phrase = 'Unique long test phrase!';
const next = 'Another new test phrase.';
const sample = 'synthetic-entry-stays-private';
const directory = createStore('vector-private-directory', 'keyval');
afterEach(async () => {
  endSpace();
  await clear(directory);
  localStorage.clear();
  sessionStorage.clear();
});

describe('independent local spaces', () => {
  it('uses the same Unicode, padding, diversity and prefix rules for feedback and saving', () => {
    const dozen = '春夏秋🌱'.repeat(3);
    for (const [text, problem] of [
      [dozen, null],
      ['  ' + dozen.slice(0, -2) + '  ', 'short'],
      ['春夏🌱'.repeat(4), 'repeated'],
      ['   VeCtOr-' + dozen, 'reserved'],
      ['abcd'.repeat(128), null],
      ['abcd'.repeat(128) + ' ', 'long'],
    ] as const) {
      expect(passphraseIssue(text)).toBe(problem);
      expect(validPassphrase(text)).toBe(problem === null);
    }
  });

  it('rejects short or degenerate passphrases and creates a random recovery key', () => {
    expect(validPassphrase('12345678')).toBe(false);
    expect(validPassphrase('a'.repeat(40))).toBe(false);
    expect(validPassphrase('  123  ')).toBe(false);
    expect(validPassphrase(phrase)).toBe(true);
    const key = generateRecoveryKey();
    expect(key).toMatch(/^VECTOR-(?:[A-F0-9]{6}-){7}[A-F0-9]{6}$/);
    expect(validPassphrase(key)).toBe(false);
    expect(key).not.toBe(generateRecoveryKey());
  });

  it('authenticates the vault, storage domain, record and every ciphertext', async () => {
    const rescue = generateRecoveryKey();
    const a = await createSpaceSlots(phrase, rescue);
    const b = await createSpaceSlots(phrase, rescue);
    const session = await unlockSpaceKeys(a, phrase);
    const other = await unlockSpaceKeys(b, phrase);
    const sealed = session.seal('title', sample);
    expect(session.seal('title', sample)).not.toEqual(sealed);
    expect(sealed).not.toContain(sample);
    expect(session.open('title', sealed)).toBe(sample);
    expect(() => session.open('content', sealed)).toThrow();
    expect(() => other.open('title', sealed)).toThrow();
    expect(() => session.open('title', sample)).toThrow();
    expect(() =>
      session.open(
        'title',
        sealed.slice(0, 41) + (sealed[41] === 'B' ? 'A' : 'B') + sealed.slice(42),
      ),
    ).toThrow();
    await expect(unlockSpaceKeys({ ...a, id: b.id }, phrase)).rejects.toThrow();
    expect(() => validateSlots({ ...a, passphrase: { ...a.passphrase, salt: '' } })).toThrow();
    session.destroy();
    other.destroy();
    expect(session.secret).toBe('');
    expect(() => session.open('title', sealed)).toThrow();
    expect(() => session.seal('title', '')).toThrow();
  });

  it('rewraps with a new passphrase and a separate recovery key without rewriting data', async () => {
    const rescue = generateRecoveryKey();
    const later = generateRecoveryKey();
    const slots = await createSpaceSlots(phrase, rescue);
    const old = await unlockSpaceKeys(slots, phrase);
    const cipher = old.seal('draft', [sample]);
    old.destroy();
    const rotated = await rotateSpaceSlots(slots, rescue, 'recovery', next, later);
    expect(rotated.id).toBe(slots.id);
    await expect(unlockSpaceKeys(rotated, phrase)).rejects.toThrow();
    await expect(unlockSpaceKeys(rotated, rescue, 'recovery')).rejects.toThrow();
    const a = await unlockSpaceKeys(rotated, next);
    const b = await unlockSpaceKeys(rotated, later.toLowerCase(), 'recovery');
    expect(a.open('draft', cipher)).toEqual([sample]);
    expect(b.open('draft', cipher)).toEqual([sample]);
    a.destroy();
    b.destroy();
  });

  it('keeps a 48-hex-character passphrase usable and authenticates the entire backup header', async () => {
    const key = generateRecoveryKey();
    const hex = 'abcdef01'.repeat(6);
    const slots = await createSpaceSlots(hex, key);
    const session = await unlockSpaceKeys(slots, hex);
    const file = await encryptVaultBackupFile({ sample }, session.secret, slots);
    session.destroy();
    expect((await openBackupFile(file, hex)).value).toEqual({ sample });
    expect((await openBackupFile(file, key)).value).toEqual({ sample });
    const modified = structuredClone(file);
    modified.space!.passphrase.salt = slots.recovery.salt;
    await expect(openBackupFile(modified, key)).rejects.toThrow();
    await expect(
      openBackupFile({ ...file, ciphertext: file.ciphertext.slice(4) }, key),
    ).rejects.toThrow();
    expect(JSON.stringify(file)).not.toContain(sample);
  });

  it('keeps raw DB values, mirrors and API session values sealed and fails closed after lock', async () => {
    const session = await prepareSpace(phrase, generateRecoveryKey());
    expect(await readDirectory()).toBeUndefined();
    await activateSpace(session);
    const raw = createStore(spaceDatabase(session.slots.id), 'keyval');
    await save(K.entries, [{ content: sample }]);
    await rawVaultTransaction(['draft'], (values) => {
      values.draft = sample;
    });
    accountLocalStorage.setItem('test', sample);
    accountSessionStorage.setItem('test', sample);
    expect(await get(K.entries, raw)).toMatch(/^vs1\./);
    expect(await get('draft', raw)).toMatch(/^vs1\./);
    expect(JSON.stringify([localStorage, sessionStorage])).not.toContain(sample);
    expect(accountSessionStorage.getItem('test')).toBe(sample);
    const slots = session.slots;
    endSpace();
    expect(spaceLocked()).toBe(true);
    await expect(read('draft')).rejects.toThrow();
    await expect(save('draft', 'x')).rejects.toThrow();
    expect(accountLocalStorage.getItem('test')).toBeNull();
    await expect(openSpace(slots, next)).rejects.toThrow();
    await openSpace(slots, phrase);
    expect(await read('draft')).toBe(sample);
    await set('draft', sample, raw);
    await expect(read('draft')).rejects.toThrow();
    endSpace();
    await set(K.passwordSalt, 'broken', raw);
    await expect(openSpace(slots, phrase)).rejects.toThrow();
    expect(spaceLocked()).toBe(true);
  });

  it('rejects a concurrent publication and cannot take over an open space', async () => {
    const candidate = await prepareSpace(phrase, generateRecoveryKey());
    const competitor = await createSpaceSlots(next, generateRecoveryKey());
    expect(() => beginSpace(candidate)).toThrow();
    await set('active', competitor, directory);
    await expect(activateSpace(candidate)).rejects.toThrow();
    expect(await readDirectory()).toEqual(competitor);
    expect(spaceLocked()).toBe(true);
  });
});
