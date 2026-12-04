import { SecurityService } from './securityService';

/** Self-describing envelope; its payload is binary and never contains plaintext. */
export interface EncryptedMediaBytes {
  ciphertext: ArrayBuffer;
  salt: Uint8Array;
  iv: Uint8Array;
  iterations: number;
}

export async function encryptMediaBytes(
  data: ArrayBuffer,
  password: string,
): Promise<EncryptedMediaBytes> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const iterations = SecurityService.getCurrentIterations();
  const key = await SecurityService.deriveKey(password, salt, iterations);
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data);
  return { ciphertext, salt, iv, iterations };
}

export async function decryptMediaBytes(
  value: EncryptedMediaBytes,
  password: string,
): Promise<ArrayBuffer> {
  if (
    !Number.isInteger(value.iterations) ||
    value.iterations < 100_000 ||
    value.iterations > 2_000_000
  ) {
    throw new Error('Invalid media encryption parameters');
  }
  const key = await SecurityService.deriveKey(password, value.salt, value.iterations);
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: value.iv }, key, value.ciphertext);
}
