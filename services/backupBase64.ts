// Keep all non-final chunks aligned to complete Base64 quartets.
const chunkSize = 3 * 8192;
export function encodeBase64(bytes: Uint8Array): string {
  const native = bytes as Uint8Array & { toBase64?: () => string };
  if (native.toBase64) return native.toBase64();
  const chunks: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    chunks.push(btoa(String.fromCharCode(...bytes.subarray(offset, offset + chunkSize))));
  }
  return chunks.join('');
}

export async function encodeBlob(blob: Blob) {
  const chunks: string[] = [];
  const block = 3 * 1024 * 1024;
  for (let offset = 0; offset < blob.size; offset += block) {
    chunks.push(
      encodeBase64(new Uint8Array(await blob.slice(offset, offset + block).arrayBuffer())),
    );
  }
  return chunks.join('');
}

// A repeating group over a whole video can overflow the regexp engine's stack.
// Only the last quartet may have padding or unused bits.
export function validBase64(value: string, size: number) {
  if (value.length !== Math.ceil(size / 3) * 4) return false;
  if (!value) return size === 0;
  const padding = (3 - (size % 3)) % 3;
  if (
    value.indexOf('=') !== (padding ? value.length - padding : -1) ||
    /[^A-Za-z0-9+/=]/.test(value)
  )
    return false;
  const tail = value.slice(-4);
  try {
    const binary = atob(tail);
    return binary.length === 3 - padding && btoa(binary) === tail;
  } catch {
    return false;
  }
}

export function decodeBase64(value: string) {
  const native = Uint8Array as typeof Uint8Array & {
    fromBase64?: (input: string) => Uint8Array<ArrayBuffer>;
  };
  if (native.fromBase64) return native.fromBase64(value);
  const padding = value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0;
  const result = new Uint8Array((value.length / 4) * 3 - padding);
  const encodedChunk = (chunkSize / 3) * 4;
  for (let offset = 0; offset < value.length; offset += encodedChunk) {
    const binary = atob(value.slice(offset, offset + encodedChunk));
    for (let i = 0; i < binary.length; i++) result[(offset / 4) * 3 + i] = binary.charCodeAt(i);
  }
  return result;
}
