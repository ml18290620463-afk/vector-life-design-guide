import { describe, it, expect, vi, afterEach } from 'vitest';
import { imageTargetSize, preprocessMedia, validateVideoDuration } from './mediaPreprocessor';

describe('media preprocessing', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
  it('allows longer videos up to five minutes', () => {
    expect(() => validateVideoDuration(100)).not.toThrow();
    expect(() => validateVideoDuration(300)).not.toThrow();
    expect(() => validateVideoDuration(300.1)).toThrow('视频不能超过 5 分钟');
  });
  it('compresses a large bitmap and closes the bitmap', async () => {
    const close = vi.fn();
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({ width: 4000, height: 3000, close }),
    );
    const drawImage = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage,
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) =>
      cb(new Blob(['x'], { type: 'image/webp' })),
    );
    const file = new File(['original'], 'a.png', { type: 'image/png' });
    const result = await preprocessMedia(file, file.type);
    expect(result.blob.type).toBe('image/webp');
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 2048, 1536);
    expect(close).toHaveBeenCalledOnce();
  });
  it('scales ordinary images by long edge and long screenshots by short edge', () => {
    expect(imageTargetSize(4000, 3000)).toEqual({ width: 2048, height: 1536 });
    expect(imageTargetSize(2000, 10000)).toEqual({ width: 1440, height: 7200 });
  });
  it('keeps GIF bytes untouched', async () => {
    const file = new File(['gif'], 'a.gif', { type: 'image/gif' });
    expect((await preprocessMedia(file, file.type)).blob).toBe(file);
  });
  it('keeps MP4 originals through 256 MiB and rejects larger files', async () => {
    const file = new File(['x'], 'a.mp4', { type: 'video/mp4' });
    const max = 256 * 1024 * 1024;
    Object.defineProperty(file, 'size', { value: max, configurable: true });
    expect((await preprocessMedia(file, file.type)).blob).toBe(file);
    Object.defineProperty(file, 'size', { value: max + 1 });
    await expect(preprocessMedia(file, file.type)).rejects.toThrow('视频不能超过 256 MiB');
  });
});
