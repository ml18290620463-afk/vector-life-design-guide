import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { decodeBase64, encodeBase64, validBase64 } from './backupBase64';
import type { SpaceSlots, SpaceSession } from './spaceSession';

const utf8 = new TextEncoder();
const decode = new TextDecoder('utf-8', { fatal: true });
const random = (length: number) => crypto.getRandomValues(new Uint8Array(length));
const uuid = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
type Method = 'passphrase' | 'recovery';
const format = 'vector-keyring-v1';
const invalid = () => new Error('口令或恢复密钥不正确，也可能是资料损坏。原资料未改动。');

/** Keep an unsuccessful credential check distinct from errors reading the vault. */
export class SpaceCredentialError extends Error {
  constructor() {
    super('口令或恢复密钥验证失败。');
  }
}

export const MIN_PASSPHRASE_LENGTH = 12;

/** One set of rules for live feedback, creation and key rotation. */
export function passphraseChecks(value: string) {
  const trimmed = value.trim();
  return {
    length: [...trimmed].length >= MIN_PASSPHRASE_LENGTH,
    variety: new Set(trimmed).size >= 4,
    prefix: !/^VECTOR-/i.test(trimmed),
    size: value.length <= 512,
  };
}
export function passphraseIssue(value: string) {
  const checks = passphraseChecks(value);
  if (!checks.prefix) return 'reserved';
  if (!checks.length) return 'short';
  if (!checks.size) return 'long';
  if (!checks.variety) return 'repeated';
  return null;
}
export const validPassphrase = (value: string) => passphraseIssue(value) === null;
export function generateRecoveryKey() {
  const bytes = random(24);
  try {
    return (
      'VECTOR-' +
      Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase()
        .match(/.{6}/g)!
        .join('-')
    );
  } finally {
    bytes.fill(0);
  }
}
function normalizeRecovery(key: string) {
  const canonical = key
    .replace(/[\s-]/g, '')
    .toUpperCase()
    .replace(/^VECTOR/, '');
  if (!/^[0-9A-F]{48}$/.test(canonical)) throw invalid();
  return canonical;
}
export function validateSlots(slots: SpaceSlots) {
  if (slots?.format !== format || !uuid.test(slots.id)) throw invalid();
  for (const value of [slots.passphrase, slots.recovery]) {
    if (
      !value ||
      typeof value.wrapped !== 'string' ||
      typeof value.iv !== 'string' ||
      typeof value.salt !== 'string' ||
      !validBase64(value.salt, 16) ||
      !validBase64(value.iv, 12) ||
      !validBase64(value.wrapped, 48)
    )
      throw invalid();
  }
}
async function wrappingKey(method: Method, input: string, salt: Uint8Array<ArrayBuffer>) {
  if (!input || input.length > 512) throw invalid();
  const bytes = utf8.encode(method === 'recovery' ? normalizeRecovery(input) : input);
  try {
    const key = await crypto.subtle.importKey('raw', bytes, 'PBKDF2', false, ['deriveKey']);
    return await crypto.subtle.deriveKey(
      { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600_000 },
      key,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt'],
    );
  } finally {
    bytes.fill(0);
  }
}
function binding(id: string, method: Method) {
  return utf8.encode([format, id, method, 'PBKDF2-SHA256-600000', 'AES-256-GCM'].join('|'));
}
async function wrap(id: string, master: Uint8Array<ArrayBuffer>, input: string, method: Method) {
  const iv = random(12);
  const salt = random(16);
  const result = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: binding(id, method) },
    await wrappingKey(method, input, salt),
    master,
  );
  return {
    iv: encodeBase64(iv),
    salt: encodeBase64(salt),
    wrapped: encodeBase64(new Uint8Array(result)),
  };
}
async function unwrap(slots: SpaceSlots, input: string, method: Method) {
  validateSlots(slots);
  const slot = slots[method];
  try {
    return new Uint8Array(
      await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: decodeBase64(slot.iv), additionalData: binding(slots.id, method) },
        await wrappingKey(method, input, decodeBase64(slot.salt)),
        decodeBase64(slot.wrapped),
      ),
    );
  } catch {
    throw new SpaceCredentialError();
  }
}

async function makeSlots(
  id: string,
  master: Uint8Array<ArrayBuffer>,
  passphrase: string,
  recovery: string,
): Promise<SpaceSlots> {
  if (!validPassphrase(passphrase))
    throw new Error(
      `请使用至少 ${MIN_PASSPHRASE_LENGTH} 个字符的独立长口令，避免重复字符或以 VECTOR- 开头。`,
    );
  const [pass, rescue] = await Promise.all([
    wrap(id, master, passphrase, 'passphrase'),
    wrap(id, master, recovery, 'recovery'),
  ]);
  return { format, id, passphrase: pass, recovery: rescue };
}
export async function createSpaceSlots(passphrase: string, recovery: string) {
  const master = random(32);
  try {
    return await makeSlots(crypto.randomUUID(), master, passphrase, recovery);
  } finally {
    master.fill(0);
  }
}
export async function rotateSpaceSlots(
  slots: SpaceSlots,
  input: string,
  method: Method,
  next: string,
  recovery: string,
) {
  const master = await unwrap(slots, input, method);
  try {
    return await makeSlots(slots.id, master, next, recovery);
  } finally {
    master.fill(0);
  }
}
export async function verifySpaceCredential(slots: SpaceSlots, input: string) {
  (await unwrap(slots, input, 'passphrase')).fill(0);
}

// IndexedDB read-modify-write callbacks must remain synchronous. Use an audited
// AEAD with a fresh 192-bit nonce, binding each ciphertext to its space and key.
export async function unlockSpaceKeys(
  slots: SpaceSlots,
  input: string,
  method: Method = 'passphrase',
): Promise<SpaceSession> {
  const master = await unwrap(slots, input, method);
  try {
    const material = await crypto.subtle.importKey('raw', master, 'HKDF', false, ['deriveBits']);
    async function derive(info: string) {
      return new Uint8Array(
        await crypto.subtle.deriveBits(
          {
            name: 'HKDF',
            hash: 'SHA-256',
            salt: utf8.encode(slots.id),
            info: utf8.encode(format + ':' + info),
          },
          material,
          256,
        ),
      );
    }
    const key = await derive('records');
    const internal = await derive('legacy-domains');
    let secret = encodeBase64(internal);
    internal.fill(0);
    const aad = (domain: string) => {
      if (!secret) throw new Error('私人空间已锁定');
      return utf8.encode([format, slots.id, domain].join('|'));
    };
    return {
      slots,
      // An internal key for existing media / checkpoint primitives, never the user's passphrase.
      get secret() {
        return secret;
      },
      hash: 'vector-space-v1:' + slots.id,
      salt: slots.id,
      seal(domain, value) {
        const nonce = random(24);
        const plaintext = utf8.encode(JSON.stringify(value));
        try {
          const box = xchacha20poly1305(key, nonce, aad(domain)).encrypt(plaintext);
          return 'vs1.' + encodeBase64(nonce) + '.' + encodeBase64(box);
        } finally {
          plaintext.fill(0);
        }
      },
      open(domain, value) {
        if (typeof value !== 'string' || !value.startsWith('vs1.') || value[36] !== '.')
          throw invalid();
        const nonce = value.slice(4, 36);
        if (!validBase64(nonce, 24)) throw invalid();
        const encoded = value.slice(37);
        const cipher = decodeBase64(encoded);
        if (cipher.length < 16 || !validBase64(encoded, cipher.length)) throw invalid();
        const plaintext = xchacha20poly1305(key, decodeBase64(nonce), aad(domain)).decrypt(cipher);
        try {
          return JSON.parse(decode.decode(plaintext));
        } finally {
          plaintext.fill(0);
        }
      },
      destroy() {
        key.fill(0);
        secret = '';
      },
    };
  } finally {
    master.fill(0);
  }
}
