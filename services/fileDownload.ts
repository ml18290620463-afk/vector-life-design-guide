const UNSAFE_FILENAME_CHARS = /[<>:"/\\|?*\u0000-\u001F]/g;

export const sanitizeDownloadFilename = (filename: string) => {
  const sanitized = filename.replace(UNSAFE_FILENAME_CHARS, '_').replace(/\s+/g, ' ').trim();

  return sanitized || 'download';
};

export const downloadBlob = async (blob: Blob, filename: string) => {
  const safeName = sanitizeDownloadFilename(filename);

  // A private backup is a local download. A share sheet can be dismissed
  // without creating a file, and may suggest external recipients.
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.href = url;
  link.download = safeName;
  link.rel = 'noopener';
  link.style.display = 'none';

  document.body.appendChild(link);
  try {
    // Some hosts intercept download links. Do not signal success after a cancelled click.
    let click: MouseEvent | undefined;
    link.addEventListener(
      'click',
      (event) => {
        click = event;
      },
      { once: true },
    );
    link.click();
    if (!click || click.defaultPrevented) throw new Error('Download was blocked');
  } finally {
    document.body.removeChild(link);
    // WebKit resolves the blob asynchronously after the click.
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
};

export const downloadTextFile = async (
  content: string,
  filename: string,
  mimeType = 'text/plain;charset=utf-8',
) => {
  await downloadBlob(new Blob([content], { type: mimeType }), filename);
};
