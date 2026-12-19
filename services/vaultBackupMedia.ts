import { encodeBlob, decodeBase64, validBase64 } from './backupBase64';
import {
  getMediaBlob,
  listMediaBlobRecords,
  prepareRestoredMediaBlobs,
  replaceAllMediaBlobRecords,
} from './mediaBlobService';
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

export async function attachBackupMedia(
  backup: VaultBackup,
  readBlob = getMediaBlob,
): Promise<void> {
  const ids = referencedMedia(backup);
  if (!ids.size) return;
  const items: Array<[string, { mimeType: string; size: number; base64: string }]> = [];
  for (const id of ids) {
    const blob = await readBlob(id);
    if (!blob) throw new Error(`备份媒体无法读取：${id}，未导出任何文件`);
    items.push([
      id,
      {
        mimeType: blob.type,
        size: blob.size,
        base64: await encodeBlob(blob),
      },
    ]);
  }
  backup.mediaBlobs = { version: 1, items: Object.fromEntries(items) };
}

/** Validate the complete media payload before any restore writes occur. */
function checkedBackupMedia(backup: VaultBackup, decode: boolean) {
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
      !validBase64(item.base64, item.size)
    )
      throw new Error(`备份媒体缺失或格式无效：${id}`);
    if (decode) result.set(id, new Blob([decodeBase64(item.base64)], { type: item.mimeType }));
  }
  return result;
}

export function validateBackupMedia(backup: VaultBackup) {
  checkedBackupMedia(backup, false);
}

export function decodeBackupMedia(backup: VaultBackup) {
  return checkedBackupMedia(backup, true);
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
