export type UploadErrorCode =
  | 'secure'
  | 'locked'
  | 'quota'
  | 'format'
  | 'size'
  | 'duration'
  | 'unknown';
export class MediaUploadError extends Error {
  constructor(
    public code: UploadErrorCode,
    message: string,
  ) {
    super(message);
  }
}
const types: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
};
export function normalizeMediaMime(file: File): string {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (extension === 'heic' || extension === 'heif' || /hei[cf]/i.test(file.type))
    throw new MediaUploadError('format', '暂不支持 HEIC/HEIF 格式，请转换为 JPEG 或 PNG');
  const mime = file.type.toLowerCase() || types[extension];
  if (!mime || !Object.values(types).includes(mime))
    throw new MediaUploadError(
      'format',
      '不支持的文件格式，请选择 JPEG、PNG、WebP、GIF、MP4、MOV 或 WebM',
    );
  return mime;
}
export function mediaUploadErrorMessage(error: unknown): string {
  if (error instanceof MediaUploadError) return error.message;
  const e = error as { name?: string; message?: string } | null;
  if (e?.name === 'QuotaExceededError') return '存储空间已满，请清理空间后重试';
  if (
    e?.name === 'VaultLockedError' ||
    /vault.*locked|资料库.*锁|解锁资料库|未解锁/i.test(e?.message ?? '')
  )
    return '资料库未解锁，请先解锁';
  if (!globalThis.crypto?.subtle)
    return '当前环境不是安全上下文，无法加密上传，请使用 HTTPS 或 localhost';
  return '素材读取或写入失败，请重试';
}
