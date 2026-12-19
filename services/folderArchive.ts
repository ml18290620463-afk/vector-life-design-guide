import { encodeBase64, decodeBase64 } from './backupBase64';
import { mediaBinding, readMediaRecord } from './mediaBlobService';
import { mediaBuffer, decryptMediaBytes } from './mediaBlobCrypto';
import { referencedMedia, attachBackupMedia, validateBackupMedia } from './vaultBackupMedia';
import { validateVaultBackup } from './vaultBackupValidation';
import {
  encryptVaultBackupFile,
  openBackupFile,
  isEncryptedVaultBackup,
  decryptVaultBackupFile,
} from './vaultBackupFile';
import type { VaultBackup } from './vaultBackupTypes';
import { checkSession, type SpaceSession } from './spaceSession';

interface Attachment {
  blobId: string;
  size: number;
  mimeType: string;
  createdAt: number;
  salt: string;
  iv: string;
  iterations: number;
  hash: string;
}
interface Archive {
  format: 'vector-folder-v1';
  backup: VaultBackup;
  media: Attachment[];
}
type ReadFile = (name: string) => Promise<File>;
const damaged = () => new Error('备份不完整或文件损坏，请选择其他版本。');
export async function digest(data: ArrayBuffer) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data)), (x) =>
    x.toString(16).padStart(2, '0'),
  ).join('');
}
const readFrom =
  (folder: FileSystemDirectoryHandle): ReadFile =>
  async (name) =>
    (await folder.getFileHandle(name)).getFile();
const mediaName = (hash: string) => 'media-' + hash + '.bin';
async function write(
  folder: FileSystemDirectoryHandle,
  name: string,
  bytes: ArrayBuffer,
  session: SpaceSession,
) {
  checkSession(session);
  const handle = await folder.getFileHandle(name, { create: true });
  const stream = await handle.createWritable();
  try {
    checkSession(session);
    await stream.write(bytes);
    checkSession(session);
    await stream.close();
  } catch (error) {
    await stream.abort().catch(() => undefined);
    throw error;
  }
  const file = await handle.getFile();
  if ((await digest(await file.arrayBuffer())) !== (await digest(bytes))) throw damaged();
  return file;
}
async function readMedia(item: Attachment, read: ReadFile, password: string, spaceId: string) {
  if (!/^[a-f0-9]{64}$/.test(item.hash)) throw damaged();
  const file = await read(mediaName(item.hash));
  if (file.size !== item.size + 16) throw damaged();
  const ciphertext = await file.arrayBuffer();
  if ((await digest(ciphertext)) !== item.hash) throw damaged();
  const bytes = await decryptMediaBytes(
    {
      ciphertext,
      iv: decodeBase64(item.iv),
      salt: decodeBase64(item.salt),
      iterations: item.iterations,
    },
    password,
    mediaBinding(item, spaceId),
  );
  if (bytes.byteLength !== item.size) throw damaged();
  return new Blob([bytes], { type: item.mimeType });
}
function validateIndex(value: unknown): Archive {
  const index = value as Archive;
  if (index?.format !== 'vector-folder-v1' || !Array.isArray(index.media)) throw damaged();
  validateVaultBackup(index.backup);
  const ids = referencedMedia(index.backup);
  if (index.backup.mediaBlobs || ids.size !== index.media.length) throw damaged();
  for (const item of index.media) if (!ids.delete(item.blobId)) throw damaged();
  return index;
}
export type Kind = 'daily' | 'manual' | 'before';
export async function writeVersion(
  folder: FileSystemDirectoryHandle,
  backup: VaultBackup,
  session: SpaceSession,
  kind: Kind,
  previous?: string,
) {
  const read = readFrom(folder);
  const media: Attachment[] = [];
  const index: Archive = { format: 'vector-folder-v1', backup, media };
  for (const id of referencedMedia(backup)) {
    checkSession(session);
    const record = await readMediaRecord(id);
    if (!record?.encryption || record.data || record.blobId !== id) throw damaged();
    const { blobId, mimeType, size, createdAt, encryption } = record;
    const bytes = await mediaBuffer(encryption.ciphertext);
    const hash = await digest(bytes);
    const item = {
      blobId,
      mimeType,
      size,
      createdAt,
      hash,
      iv: encodeBase64(encryption.iv),
      salt: encodeBase64(encryption.salt),
      iterations: encryption.iterations,
    };
    const name = mediaName(hash);
    let exists = true;
    try {
      await folder.getFileHandle(name);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'NotFoundError')) throw error;
      exists = false;
    }
    if (!exists) await write(folder, name, bytes, session);
    // Check even reused media before publishing an index. Never overwrite an existing file.
    await readMedia(item, read, session.secret, session.slots.id);
    media.push(item);
  }
  checkSession(session);
  const fingerprint = await digest(
    new TextEncoder().encode(
      JSON.stringify({
        ...index,
        backup: { ...backup, exportedAt: undefined },
        slots: session.slots,
      }),
    ).buffer as ArrayBuffer,
  );
  if (kind === 'daily' && previous === fingerprint) return;
  const encrypted = await encryptVaultBackupFile(index, session.secret, session.slots);
  const name = 'VECTOR-' + Date.now() + '-' + kind + '-' + crypto.randomUUID() + '.vector';
  const file = await write(
    folder,
    name,
    new TextEncoder().encode(JSON.stringify(encrypted)).buffer as ArrayBuffer,
    session,
  );
  const raw = JSON.parse(await file.text());
  validateIndex(await decryptVaultBackupFile(raw, session.secret));
  checkSession(session);
  return {
    fingerprint,
    name,
    verifiedAt: Date.now(),
    indexDigest: await digest(await file.arrayBuffer()),
  };
}

export const archivePattern = /^VECTOR-(\d{13})-(daily|manual|before)-[a-f0-9-]{36}\.vector$/;
export function versionList(files: File[]) {
  return files
    .filter((f) => archivePattern.test(f.name) && f.size > 0)
    .sort((a, b) => b.name.localeCompare(a.name));
}
const sources = new WeakMap<File, ReadFile>();
export function linkVersions(files: File[]) {
  const groups = new Map<string, Map<string, File>>();
  const group = (f: File) => f.webkitRelativePath.slice(0, -f.name.length);
  for (const f of files) {
    if (!archivePattern.test(f.name) && !/^media-[0-9a-f]{64}\.bin$/.test(f.name)) continue;
    const path = group(f);
    const map = groups.get(path) ?? new Map<string, File>();
    if (map.has(f.name)) throw damaged();
    map.set(f.name, f);
    groups.set(path, map);
  }
  const list = versionList(files);
  for (const file of list) {
    const map = groups.get(group(file))!;
    sources.set(file, async (name) => {
      const asset = map.get(name);
      if (!asset) throw damaged();
      return asset;
    });
  }
  return list;
}
export async function readHistory(folder: FileSystemDirectoryHandle) {
  const dir = folder as FileSystemDirectoryHandle & {
    values: () => AsyncIterable<FileSystemHandle>;
  };
  const files: File[] = [];
  for await (const handle of dir.values()) {
    if (handle.kind !== 'file' || !archivePattern.test(handle.name)) continue;
    const file = await (handle as FileSystemFileHandle).getFile();
    sources.set(file, readFrom(folder));
    files.push(file);
  }
  return versionList(files);
}
export async function openSelection(file: File, credential: string, fallback?: string) {
  const raw = JSON.parse(await file.text());
  const read = sources.get(file);
  if (!isEncryptedVaultBackup(raw)) {
    if (read) throw damaged();
    return { value: raw as unknown, sourcePassword: credential || fallback };
  }
  const opened = await openBackupFile(raw, credential || (raw.space ? '' : fallback || ''));
  if (!read) return opened;
  if (!raw.space) throw damaged();
  const { backup, media } = validateIndex(opened.value);
  const items = new Map(media.map((item) => [item.blobId, item]));
  const space = raw.space;
  await attachBackupMedia(backup, async (id) =>
    readMedia(items.get(id)!, read, opened.sourcePassword, space.id),
  );
  validateBackupMedia(backup);
  return { value: backup as unknown, sourcePassword: opened.sourcePassword };
}
export async function inspectSelection(file: File, credential: string) {
  const { inspectVaultBackup } = await import('./vaultBackupInspection');
  if (!sources.has(file) || !credential)
    return inspectVaultBackup(JSON.parse(await file.text()), credential);
  const { value } = await openSelection(file, credential);
  return { ...(await inspectVaultBackup(value)), encrypted: true };
}
