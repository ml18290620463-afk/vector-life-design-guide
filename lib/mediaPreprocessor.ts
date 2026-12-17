import { MediaUploadError } from '../features/now/utils/mediaUploadErrors';
import { MAX_VIDEO_DURATION_SECONDS, MAX_VIDEO_SIZE_MIB } from '../features/now/state/nowRules';

const MB = 1024 * 1024;
export function imageTargetSize(width: number, height: number) {
  const longImage = width / height > 3 || height / width > 3;
  const scale = Math.min(
    1,
    longImage ? 1440 / Math.min(width, height) : 2048 / Math.max(width, height),
  );
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
async function canvasBlob(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, 0.85));
}
interface PreparedMedia {
  blob: Blob;
  width?: number;
  height?: number;
  durationSec?: number;
}
async function compressImage(file: File): Promise<PreparedMedia> {
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined')
    return { blob: file };
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return { blob: file };
  }
  const original = { blob: file, width: bitmap.width, height: bitmap.height };
  try {
    if (file.type === 'image/gif') return original;
    const size = imageTargetSize(bitmap.width, bitmap.height);
    if (file.size <= 1.5 * MB && size.width === bitmap.width && size.height === bitmap.height)
      return original;
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext('2d');
    if (!context || typeof canvas.toBlob !== 'function') return original;
    context.drawImage(bitmap, 0, 0, size.width, size.height);
    let result = await canvasBlob(canvas, 'image/webp');
    if (!result || result.type !== 'image/webp') result = await canvasBlob(canvas, 'image/jpeg');
    return result && result.size < file.size ? { blob: result, ...size } : original;
  } catch {
    return original;
  } finally {
    bitmap.close();
  }
}
async function videoMetadata(file: File): Promise<Omit<PreparedMedia, 'blob'>> {
  if (
    typeof document === 'undefined' ||
    typeof URL.createObjectURL !== 'function' ||
    /happy-dom|jsdom/i.test(navigator.userAgent) ||
    'happyDOM' in window
  )
    return {};
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  try {
    return await new Promise<Omit<PreparedMedia, 'blob'>>((resolve) => {
      const timer = setTimeout(() => resolve({}), 10000);
      const finish = (value?: number) => {
        clearTimeout(timer);
        resolve({
          durationSec: value,
          width: video.videoWidth || undefined,
          height: video.videoHeight || undefined,
        });
      };
      video.preload = 'metadata';
      video.onloadedmetadata = () => {
        if (Number.isFinite(video.duration)) finish(video.duration);
        else video.currentTime = 1e101;
      };
      video.onseeked = () => finish(Number.isFinite(video.duration) ? video.duration : undefined);
      video.onerror = () => finish();
      video.src = url;
    });
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}
export function validateVideoDuration(durationSec: number | undefined) {
  if (durationSec !== undefined && durationSec > MAX_VIDEO_DURATION_SECONDS)
    throw new MediaUploadError('duration', `视频不能超过 ${MAX_VIDEO_DURATION_SECONDS / 60} 分钟`);
}
export async function preprocessMedia(file: File, mime: string): Promise<PreparedMedia> {
  const image = mime.startsWith('image/');
  if (!image && file.size > MAX_VIDEO_SIZE_MIB * MB)
    throw new MediaUploadError('size', `视频不能超过 ${MAX_VIDEO_SIZE_MIB} MiB`);
  if (image && file.size > (mime === 'image/gif' ? 10 : 30) * MB)
    throw new MediaUploadError(
      'size',
      mime === 'image/gif' ? 'GIF 不能超过 10MB' : '图片原文件不能超过 30MB',
    );
  const source =
    file.type === mime
      ? file
      : new File([file], file.name, { type: mime, lastModified: file.lastModified });
  if (image) {
    const result = await compressImage(source);
    if (result.blob.size > 10 * MB) throw new MediaUploadError('size', '图片处理后不能超过 10MB');
    return result;
  }
  const metadata = await videoMetadata(source);
  validateVideoDuration(metadata.durationSec);
  return { blob: source, ...metadata };
}
