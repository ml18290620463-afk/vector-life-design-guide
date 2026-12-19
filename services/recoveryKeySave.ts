import { downloadBlob } from './fileDownload';

type SpaceText = (zh: string, en: string) => string;
export type KeySaveMethod = 'copy' | 'image';

type SaveWindow = Window & {
  showSaveFilePicker?: (options: {
    suggestedName: string;
    types: { description: string; accept: Record<string, string[]> }[];
  }) => Promise<FileSystemFileHandle>;
};

/** The offline card intentionally contains only the recovery key, never the passphrase or journal.
 * Draw explicit strings so no form values, DOM snapshots or external fonts enter the image. */
async function keyImage(value: string, date: string, t: SpaceText) {
  const canvas = document.createElement('canvas');
  canvas.width = 1440;
  canvas.height = 810;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No canvas');
  ctx.fillStyle = '#f0f5fb';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#304e6b';
  ctx.font = '500 38px system-ui, sans-serif';
  ctx.fillText('VECTOR', 100, 122);
  ctx.textAlign = 'right';
  ctx.font = '32px system-ui, sans-serif';
  ctx.fillText(date, 1340, 122);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#303d4b';
  ctx.font = '500 48px system-ui, sans-serif';
  ctx.fillText(t('恢复密钥', 'Recovery key'), 100, 249);
  ctx.fillStyle = 'white';
  ctx.beginPath();
  ctx.roundRect(90, 306, 1260, 216, 34);
  ctx.fill();
  ctx.fillStyle = '#233f5c';
  ctx.font = '500 52px ui-monospace, Menlo, Consolas, monospace';
  const groups = value.split('-');
  const split = Math.ceil(groups.length / 2);
  ctx.fillText(groups.slice(0, split).join('-') + '-', 142, 395, 1156);
  ctx.fillText(groups.slice(split).join('-'), 142, 473, 1156);
  ctx.fillStyle = '#526075';
  ctx.font = '32px system-ui, sans-serif';
  ctx.fillText(
    t(
      '在解锁页选择「忘记口令」，输入完整密钥。',
      'Choose “Forgot passphrase” and enter the complete key.',
    ),
    100,
    636,
    1240,
  );
  ctx.fillText(
    t('请离线保管，与加密备份分开存放。', 'Keep this key offline, separate from your backup.'),
    100,
    700,
    1240,
  );
  try {
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (file) =>
          file?.size && file.type === 'image/png' ? resolve(file) : reject(new Error('No image')),
        'image/png',
      );
    });
  } finally {
    canvas.width = 0;
  }
}

// Invoke the native picker inside the user gesture. Closing a picker is not a save.
export async function saveRecoveryKey(
  value: string,
  method: KeySaveMethod,
  t: SpaceText,
  signal?: AbortSignal,
) {
  if (method === 'copy') {
    await navigator.clipboard.writeText(value);
    return;
  }
  const date = new Date().toLocaleDateString('sv-SE');
  const filename = 'VECTOR-recovery-' + date + '.png';
  const host = window as SaveWindow;
  if (!host.showSaveFilePicker || window.top !== window) {
    // Safari and embedded browsers do not report download completion to web pages.
    if (!('download' in document.createElement('a'))) throw new Error('Download unsupported');
    const png = await keyImage(value, date, t);
    signal?.throwIfAborted();
    await downloadBlob(png, filename);
    return;
  }
  const handle = await host.showSaveFilePicker({
    suggestedName: filename,
    types: [{ description: 'PNG', accept: { 'image/png': ['.png'] } }],
  });
  signal?.throwIfAborted();
  const png = await keyImage(value, date, t);
  signal?.throwIfAborted();
  const stream = await handle.createWritable();
  try {
    signal?.throwIfAborted();
    await stream.write(png);
    signal?.throwIfAborted();
    await stream.close();
  } catch (error) {
    await stream.abort().catch(() => undefined);
    throw error;
  }
  const stored = await handle.getFile();
  if (stored.size !== png.size || !stored.size) throw new Error('Incomplete download');
  const original = new Uint8Array(await png.arrayBuffer());
  const copy = new Uint8Array(await stored.arrayBuffer());
  if (!original.every((byte, i) => byte === copy[i])) throw new Error('Saved file differs');
}
