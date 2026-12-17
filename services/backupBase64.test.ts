// @vitest-environment node
import { expect, it } from 'vitest';
import { decodeBase64, encodeBlob, validBase64 } from './backupBase64';

it('round-trips a large video across chunk boundaries without overflowing the stack', async () => {
  const block = 3 * 1024 * 1024;
  const bytes = new Uint8Array(block + 1);
  bytes[0] = 255;
  bytes[block - 1] = 42;
  bytes[block] = 17;
  const encoded = await encodeBlob(new Blob([bytes], { type: 'video/mp4' }));
  expect(validBase64(encoded, bytes.length)).toBe(true);
  expect(Buffer.from(decodeBase64(encoded)).equals(bytes)).toBe(true);
});

it('validates the size, padding and canonical trailing bits', () => {
  expect(validBase64('', 0)).toBe(true);
  expect(validBase64('YQ==', 1)).toBe(true);
  expect(validBase64('YWI=', 2)).toBe(true);
  expect(validBase64('YWJj', 3)).toBe(true);
  expect(validBase64('YR==', 1)).toBe(false);
  expect(validBase64('YQ==YWJj', 6)).toBe(false);
  expect(validBase64('Y Q=', 2)).toBe(false);
  expect(validBase64('YQ==', 2)).toBe(false);
  expect(validBase64('YQ==', 4)).toBe(false);
});
