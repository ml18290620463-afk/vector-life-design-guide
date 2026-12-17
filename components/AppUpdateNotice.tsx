import { useState, useSyncExternalStore } from 'react';
import { serviceWorkerStatus } from '../lib/pwaRegister';

export function AppUpdateNotice() {
  const available = useSyncExternalStore(
    serviceWorkerStatus.onUpdateAvailable,
    serviceWorkerStatus.isUpdateAvailable,
    () => false,
  );
  const [dismissed, setDismissed] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!available || dismissed) return null;
  const apply = async () => {
    setBusy(true);
    setError('');
    try {
      await serviceWorkerStatus.applyUpdate();
    } catch {
      setError('更新失败，请稍后重试。');
    } finally {
      setBusy(false);
    }
  };
  return (
    <aside className="app-update-notice" aria-label="版本更新">
      <p role="status">
        {confirming
          ? '更新会重新载入页面，未保存内容可能丢失。确认继续？'
          : '新版本已就绪，请先保存正在编辑的内容。'}
      </p>
      {error && <p role="alert">{error}</p>}
      <div>
        {confirming ? (
          <>
            <button type="button" disabled={busy} onClick={() => setConfirming(false)}>
              取消
            </button>
            <button type="button" disabled={busy} onClick={() => void apply()}>
              {busy ? '更新中…' : '确认重新载入'}
            </button>
          </>
        ) : (
          <>
            <button type="button" disabled={busy} onClick={() => setDismissed(true)}>
              稍后
            </button>
            <button type="button" disabled={busy} onClick={() => setConfirming(true)}>
              保存好了，更新
            </button>
          </>
        )}
      </div>
    </aside>
  );
}
