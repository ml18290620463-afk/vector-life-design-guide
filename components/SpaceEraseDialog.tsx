import { useState } from 'react';
import { SilkModal } from './silk/SilkModal';
import { useAppStore } from '../stores/appStore';
import { AppState } from '../types';
import { erasePrivateContent } from '../services/spaceErase';
import './privateSpace.css';

export default function SpaceEraseDialog({ onCancel }: { onCancel: () => void }) {
  const zh = useAppStore((s) => s.language) === 'zh';
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <SilkModal
      open
      title={zh ? '清空当前私人空间？' : 'Clear this private space?'}
      onClose={() => {
        if (!busy) onCancel();
      }}
    >
      <form
        className="space-preferences"
        onSubmit={async (event) => {
          event.preventDefault();
          if (busy) return;
          setBusy(true);
          try {
            await erasePrivateContent(pass);
            useAppStore.getState().setAppState(AppState.LOGIN);
          } catch {
            setError(
              zh
                ? '未能确认清理完成，请核对口令和本机存储。'
                : 'Unable to confirm removal. Check your passphrase and storage.',
            );
            setBusy(false);
          }
        }}
      >
        <p>
          {zh
            ? '将永久清除本机当前空间的记录、附件、草稿、分身与设置。口令、迁移前的旧版副本和已导出的备份会保留。'
            : 'Permanently removes local records, attachments, drafts, companion data and settings. The passphrase, legacy copy and exported backups remain.'}
        </p>
        <label className="space-pass-field">
          {zh ? '当前口令' : 'Current passphrase'}
          <input
            required
            disabled={busy}
            type="password"
            autoComplete="current-password"
            value={pass}
            onChange={(e) => setPass(e.target.value)}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <div className="space-buttons">
          <button type="button" data-cancel onClick={onCancel} disabled={busy}>
            {zh ? '取消' : 'Cancel'}
          </button>
          <button type="submit" disabled={busy || !pass}>
            {zh ? '永久清空' : 'Permanently clear'}
          </button>
        </div>
      </form>
    </SilkModal>
  );
}
