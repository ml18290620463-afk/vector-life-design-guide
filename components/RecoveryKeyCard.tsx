import { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { downloadBlob } from '../services/fileDownload';
import type { SpaceText } from './SpaceCredentials';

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
      canvas.toBlob((file) => (file ? resolve(file) : reject(new Error('No image'))), 'image/png');
    });
  } finally {
    canvas.width = 0;
  }
}

export function RecoveryKeyCard({
  value,
  t,
  testId = 'space-key',
}: {
  value: string;
  t: SpaceText;
  testId?: string;
}) {
  const [action, setAction] = useState<'copy' | 'image'>();
  const [failure, setFailure] = useState<'copy' | 'image'>();
  const [pending, setPending] = useState(false);
  const save = async (kind: 'copy' | 'image') => {
    if (pending) return;
    setPending(true);
    setAction(undefined);
    setFailure(undefined);
    try {
      if (kind === 'copy') {
        await navigator.clipboard.writeText(value);
      } else {
        const date = new Date().toLocaleDateString('sv-SE');
        const png = await keyImage(value, date, t);
        await downloadBlob(png, 'VECTOR-recovery-' + date + '.png');
      }
      setAction(kind);
    } catch {
      setFailure(kind);
    } finally {
      setPending(false);
    }
  };
  return (
    <div className="space-key">
      <code data-testid={testId} dir="ltr">
        {value}
      </code>
      <div className="space-key-actions" aria-live="polite">
        <button type="button" disabled={pending} onClick={() => void save('copy')}>
          {action === 'copy' ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
          {action === 'copy' ? t('已复制', 'Copied') : t('复制密钥', 'Copy key')}
        </button>
        <button type="button" disabled={pending} onClick={() => void save('image')}>
          <Download size={16} aria-hidden />
          {action === 'image'
            ? t('重新下载', 'Download again')
            : t('下载密钥图片', 'Save key image')}
        </button>
      </div>
      {failure && (
        <p role="alert">
          {failure === 'copy'
            ? t('未能复制，请选中密钥手动复制。', 'Select the key and copy it manually.')
            : t('无法生成图片，请复制密钥。', 'Could not save the image. Copy the key instead.')}
        </p>
      )}
    </div>
  );
}
