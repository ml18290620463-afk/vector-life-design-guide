import { expect, it } from 'vitest';
import { decryptMediaBytes, encryptMediaBytes, mediaBuffer } from './mediaBlobCrypto';

it('encrypts binary data with a fresh salt and decrypts it using the original password', async () => {
  const original = new TextEncoder().encode('private image bytes');
  const encrypted = await encryptMediaBytes(original.buffer as ArrayBuffer, 'test-password');
  expect(new TextDecoder().decode(await mediaBuffer(encrypted.ciphertext))).not.toContain(
    'private image bytes',
  );
  expect(new Uint8Array(await decryptMediaBytes(encrypted, 'test-password'))).toEqual(original);
  await expect(decryptMediaBytes(encrypted, 'wrong-password')).rejects.toThrow();
});
