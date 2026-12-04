import { getMediaBlob, listMediaBlobRecords, prepareRestoredMediaBlobs, replaceAllMediaBlobRecords } from './mediaBlobService';
import type { VaultBackup } from './vaultBackupTypes';

/** Scan the exported snapshot, including drafts and other exported domains. */
export function referencedMedia(
  value: unknown,
  ids = new Set<string>(),
  seen = new WeakSet<object>(),
): Set<string> {
  if (!value || typeof value !== 'object' || seen.has(value)) return ids;
  seen.add(value);
  if (Array.isArray(value)) {
    for (const item of value) referencedMedia(item, ids, seen);
  } else {
    for (const [key, item] of Object.entries(value)) {
      if (key === 'blobId' && typeof item === 'string' && item) ids.add(item);
      else referencedMedia(item, ids, seen);
    }
  }
  return ids;
}

function encodeBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  return btoa(binary);
}

export async function attachBackupMedia(backup: VaultBackup): Promise<void> {
  const ids = referencedMedia(backup);
  if (!ids.size) return;
  const items: Array<[string, { mimeType: string; size: number; base64: string }]> = [];
  for (const id of ids) {
    const blob = await getMediaBlob(id);
    if (!blob) throw new Error(`备份媒体无法读取：${id}，未导出任何文件`);
    items.push([
      id,
      {
        mimeType: blob.type,
        size: blob.size,
        base64: encodeBase64(new Uint8Array(await blob.arrayBuffer())),
      },
    ]);
  }
  backup.mediaBlobs = { version: 1, items: Object.fromEntries(items) };
}

/** Validate the complete media payload before any restore writes occur. */
export function decodeBackupMedia(backup: VaultBackup): Map<string, Blob> {
  const { mediaBlobs, ...content } = backup;
  const ids = referencedMedia(content);
  const result = new Map<string, Blob>();
  if (mediaBlobs === undefined && !ids.size) return result;
  if (
    !mediaBlobs ||
    mediaBlobs.version !== 1 ||
    !mediaBlobs.items ||
    typeof mediaBlobs.items !== 'object' ||
    Array.isArray(mediaBlobs.items)
  )
    throw new Error('备份媒体区块缺失或格式无效');
  for (const id of ids) {
    const item = Object.hasOwn(mediaBlobs.items, id) ? mediaBlobs.items[id] : undefined;
    if (
      !item ||
      typeof item.mimeType !== 'string' ||
      !Number.isSafeInteger(item.size) ||
      item.size < 0 ||
      typeof item.base64 !== 'string' ||
      !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(item.base64)
    )
      throw new Error(`备份媒体缺失或格式无效：${id}`);
    const binary = atob(item.base64);
    if (binary.length !== item.size || btoa(binary) !== item.base64)
      throw new Error(`备份媒体大小或编码无效：${id}`);
    result.set(
      id,
      new Blob([Uint8Array.from(binary, (c) => c.charCodeAt(0))], { type: item.mimeType }),
    );
  }
  return result;
}

/** Prepare and stage media before the primary database restore. */
export async function stageBackupMediaRestore(
  media: Map<string, Blob>,
  mode: 'merge' | 'replace',
  assertCurrent: () => void,
  password?: string,
) {
  const previousMedia = await listMediaBlobRecords();
  if (mode === 'merge') {
    const existingIds = new Set(previousMedia.map((record) => record.blobId));
    for (const [id, blob] of media) {
    if (!existingIds.has(id)) continue;
    const existing = await getMediaBlob(id);
    const incomingBytes = new Uint8Array(await blob.arrayBuffer());
    if (
      !existing ||
      existing.type !== blob.type ||
      existing.size !== blob.size ||
      new Uint8Array(await existing.arrayBuffer()).some(
      (byte, index) => byte !== incomingBytes[index],
      )
    ) {
      throw new Error(`备份媒体编号冲突：${id}`);
    }
    }
  }
  const incomingMedia = await prepareRestoredMediaBlobs(media, password);
  const incomingIds = new Set(incomingMedia.map((record) => record.blobId));
  const nextMedia =
    mode === 'replace'
    ? incomingMedia
    : [...previousMedia.filter((record) => !incomingIds.has(record.blobId)), ...incomingMedia];
  assertCurrent();
  await replaceAllMediaBlobRecords(nextMedia);
  return previousMedia;
}

export async function rollbackBackupMediaRestore(
  previousMedia: Awaited<ReturnType<typeof listMediaBlobRecords>>,
  error: unknown,
): Promise<void> {
  try {
    await replaceAllMediaBlobRecords(previousMedia);
  } catch (rollbackError) {
    throw new AggregateError([error, rollbackError], '备份恢复失败，媒体回滚也失败');
  }
}
