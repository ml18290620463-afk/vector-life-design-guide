import { describe, it, expect } from 'vitest';
import { normalizeMediaMime, mediaUploadErrorMessage, MediaUploadError } from './mediaUploadErrors';
describe('media upload errors', () => {
  it('recognizes empty MIME from extension and rejects HEIC', () => {
    expect(normalizeMediaMime(new File(['x'], 'PHOTO.JPG'))).toBe('image/jpeg');
    expect(() => normalizeMediaMime(new File(['x'], 'photo.heic'))).toThrow('HEIC/HEIF');
  });
  it('maps size, duration, quota, lock, and unknown errors', () => {
    expect(mediaUploadErrorMessage(new MediaUploadError('size', 'too large'))).toBe('too large');
    expect(mediaUploadErrorMessage(new MediaUploadError('duration', 'too long'))).toBe('too long');
    expect(mediaUploadErrorMessage({ name: 'QuotaExceededError' })).toContain('存储空间已满');
    expect(mediaUploadErrorMessage({ name: 'VaultLockedError' })).toContain('未解锁');
    expect(mediaUploadErrorMessage(new Error('other'))).toMatch(/失败|安全上下文/);
  });
});
