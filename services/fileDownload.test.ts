import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { downloadBlob, downloadTextFile, sanitizeDownloadFilename } from './fileDownload';

describe('fileDownload', () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  let clickSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.useFakeTimers();
    URL.createObjectURL = vi.fn(() => 'blob:test-url');
    URL.revokeObjectURL = vi.fn();
    clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      this.dispatchEvent(new Event('click', { cancelable: true }));
    });
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    clickSpy.mockRestore();
    document.body.innerHTML = '';
  });

  it('sanitizes unsafe filename characters', () => {
    expect(sanitizeDownloadFilename('A/B:C*D?.txt')).toBe('A_B_C_D_.txt');
    expect(sanitizeDownloadFilename('   ')).toBe('download');
  });

  it('downloads blobs and revokes object URLs', async () => {
    await downloadBlob(new Blob(['hello']), 'note.txt');

    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(30_000);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:test-url');
    expect(document.body.querySelectorAll('a')).toHaveLength(0);
  });

  it('starts a local download even when a native share sheet is available', async () => {
    const share = vi.fn();
    vi.stubGlobal('navigator', { canShare: () => true, share });
    await downloadTextFile('encrypted', 'backup.json', 'application/json');
    expect(share).not.toHaveBeenCalled();
    expect(clickSpy).toHaveBeenCalledTimes(1);
  });

  it('rejects intercepted downloads without keeping a link around', async () => {
    document.addEventListener('click', (event) => event.preventDefault(), {
      capture: true,
      once: true,
    });
    await expect(downloadBlob(new Blob(['test']), 'note.txt')).rejects.toThrow('blocked');
    expect(document.body.querySelector('a')).toBeNull();
    vi.advanceTimersByTime(30_000);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:test-url');
  });

  it('creates text blobs with the requested filename', async () => {
    await downloadTextFile('hello', 'entry/name.txt');

    const createdBlob = (URL.createObjectURL as unknown as ReturnType<typeof vi.fn>).mock
      .calls[0][0] as Blob;
    expect(createdBlob.type).toBe('text/plain;charset=utf-8');
    expect(clickSpy).toHaveBeenCalledTimes(1);
  });
});
