import { SecurityService } from './securityService';

/** Self-describing envelope; its payload is binary and never contains plaintext. */
export interface EncryptedMediaBytes {
  ciphertext: ArrayBuffer | Blob;
  salt: Uint8Array;
  iv: Uint8Array;
  iterations: number;
}

// Keep large payloads out of IndexedDB's size-limited serialized record.
// Existing records and small attachments still use inline ArrayBuffers.
export function storedMediaBytes(data: ArrayBuffer | Blob): ArrayBuffer | Blob {
  if (data instanceof Blob || data.byteLength < 16 * 1024 * 1024) return data;
  return new Blob([data]);
}

export async function mediaBuffer(data: ArrayBuffer | Blob): Promise<ArrayBuffer> {
  return data instanceof Blob ? data.arrayBuffer() : data;
}

export async function encryptMediaBytes(
  data: ArrayBuffer | Blob,
  password: string,
  additionalData?: Uint8Array<ArrayBuffer>,
): Promise<EncryptedMediaBytes> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const iterations = SecurityService.getCurrentIterations();
  const key = await SecurityService.deriveKey(password, salt, iterations);
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, ...(additionalData ? { additionalData } : {}) },
    key,
    await mediaBuffer(data),
  );
  return { ciphertext: storedMediaBytes(ciphertext), salt, iv, iterations };
}

export async function decryptMediaBytes(
  value: EncryptedMediaBytes,
  password: string,
  additionalData?: Uint8Array<ArrayBuffer>,
): Promise<ArrayBuffer> {
  if (
    !Number.isInteger(value.iterations) ||
    value.iterations < 100_000 ||
    value.iterations > 2_000_000
  ) {
    throw new Error('Invalid media encryption parameters');
  }
  const key = await SecurityService.deriveKey(password, value.salt, value.iterations);
  return crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: value.iv, ...(additionalData ? { additionalData } : {}) },
    key,
    await mediaBuffer(value.ciphertext),
  );
}
