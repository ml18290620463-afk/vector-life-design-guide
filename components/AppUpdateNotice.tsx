import { useState, useSyncExternalStore } from 'react';
import { serviceWorkerStatus } from '../lib/pwaRegister';
import { useAppStore } from '../stores/appStore';

export function AppUpdateNotice() {
  const zh = useAppStore((s) => s.language) !== 'en';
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
      setError(zh ? '更新失败，请稍后重试。' : 'Update failed. Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <aside className="app-update-notice" aria-label={zh ? '版本更新' : 'App update'}>
      <p role="status">
        {confirming
          ? zh
            ? '将重新载入本页，未保存内容可能丢失。'
            : 'Reloading this tab may discard unsaved changes.'
          : zh
            ? '新版本已就绪，请先保存正在编辑的内容。'
            : 'Update ready. Save your work first.'}
      </p>
      {error && <p role="alert">{error}</p>}
      <div>
        {confirming ? (
          <>
            <button type="button" disabled={busy} onClick={() => setConfirming(false)}>
              {zh ? '取消' : 'Cancel'}
            </button>
            <button type="button" disabled={busy} onClick={() => void apply()}>
              {busy ? (zh ? '更新中…' : 'Updating…') : zh ? '确认重新载入' : 'Reload this tab'}
            </button>
          </>
        ) : (
          <>
            <button type="button" disabled={busy} onClick={() => setDismissed(true)}>
              {zh ? '稍后' : 'Later'}
            </button>
            <button type="button" disabled={busy} onClick={() => setConfirming(true)}>
              {zh ? '保存好了，更新' : 'Saved, update'}
            </button>
          </>
        )}
      </div>
    </aside>
  );
}
