import { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { saveRecoveryKey, type KeySaveMethod } from '../services/recoveryKeySave';
import type { SpaceText } from './SpaceCredentials';

export function RecoveryKeyCard({
  value,
  t,
  testId = 'space-key',
}: {
  value: string;
  t: SpaceText;
  testId?: string;
}) {
  const [action, setAction] = useState<KeySaveMethod>();
  const [failure, setFailure] = useState<KeySaveMethod>();
  const [pending, setPending] = useState(false);
  const save = async (kind: KeySaveMethod) => {
    if (pending) return;
    setPending(true);
    setAction(undefined);
    setFailure(undefined);
    try {
      await saveRecoveryKey(value, kind, t);
      setAction(kind);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setFailure(kind);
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
