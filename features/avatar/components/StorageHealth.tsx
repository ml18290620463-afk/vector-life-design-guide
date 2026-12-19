import { useState, useEffect } from 'react';
import { activeSpace } from '../../../services/spaceSession';
import { useAvatarLanguage } from '../../../hooks/useSharedLanguage';
import { storageHealth, requestProtection } from '../../../services/storageHealth';
import {
  directoryPicker,
  currentHistory,
  folderStatus,
  backupChanged,
  backupFolder,
  stopFolder,
} from '../../../services/folderBackup';
import type { SettingsSection } from './settingsSection';
import { ArchiveHistory } from '../../../components/ArchiveHistory';
const size = (n: number) =>
  n >= 1024 ** 3 ? (n / 1024 ** 3).toFixed(1) + ' GB' : Math.ceil(n / 1024 ** 2) + ' MB';
export function StorageHealth({
  section,
  view,
  onSelect,
  onSummary,
  selected,
}: {
  section: SettingsSection;
  view: 'home' | 'settings' | 'restore';
  onSelect: (file: File | null) => void;
  onSummary: (s: string) => void;
  selected?: File;
}) {
  const { t } = useAvatarLanguage();
  const [health, setHealth] = useState<Awaited<ReturnType<typeof storageHealth>>>();
  const [config, setConfig] = useState<Awaited<ReturnType<typeof folderStatus>>>();
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const picker = directoryPicker();
  const refresh = async () => {
    setHealth(await storageHealth());
    setConfig(await folderStatus());
  };
  useEffect(() => {
    const update = () =>
      void refresh().catch(() => setError(t('无法读取备份设置。', 'Cannot read backup settings.')));
    update();
    window.addEventListener(backupChanged, update);
    window.addEventListener('focus', update);
    return () => {
      window.removeEventListener(backupChanged, update);
      window.removeEventListener('focus', update);
    };
  }, [section.expanded, t]);
  const run = async (action: () => Promise<unknown>) => {
    setError('');
    section.setBusy(true);
    setPending(true);
    try {
      await action();
      await refresh();
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError'))
        setError(
          t(
            '操作未完成，请检查文件夹权限与可用空间。',
            'Not completed. Check folder access and free space.',
          ),
        );
    } finally {
      setPending(false);
      section.setBusy(false);
    }
  };
  const warn = health?.level === 'critical' || health?.level === 'high';
  const failed = config && (config.failure || !config.granted);
  useEffect(() => {
    onSummary(
      failed
        ? t('自动备份中断', 'Automatic backup interrupted')
        : config?.verifiedAt
          ? t('自动备份已核验', 'Folder backup checked') +
            ' · ' +
            new Date(config.verifiedAt).toLocaleString()
          : '',
    );
  }, [config, failed, t, onSummary]);
  return (
    <div className="storage-health">
      {warn && (
        <p role="alert">
          {t('浏览器可用空间偏低，请先备份。', 'Browser storage is running low. Back up soon.')}
        </p>
      )}
      {failed && (
        <p role="alert">
          {t('请在备份设置中重新选择文件夹。', 'Folder backup interrupted. Check permissions.')}
        </p>
      )}
      {view === 'settings' && (
        <>
          {((picker && navigator.locks) || config) && (
            <details name="backup-tools">
              <summary>
                {t('自动备份', 'Automatic backup')}
                <span>
                  {config
                    ? failed
                      ? t('需处理', 'Check access')
                      : t('已开启', 'On')
                    : t('未开启', 'Off')}
                </span>
              </summary>
              {config && (
                <p title={config.folderName}>
                  {t('备份位置', 'Folder')} · {config.folderName.slice(0, 15)}…
                </p>
              )}
              {picker && navigator.locks ? (
                <>
                  <p>
                    {t(
                      '解锁使用时，每天备份一次变更。请保留整个文件夹。',
                      'Checks daily while open and unlocked. Keep the entire folder.',
                    )}
                  </p>
                  {(!config || !config.granted || config.failure) && (
                    <button
                      disabled={section.busy}
                      type="button"
                      onClick={() => {
                        const session = activeSpace();
                        void run(async () => {
                          const parent = await picker();
                          if (session && activeSpace() === session)
                            await backupFolder('manual', parent);
                        });
                      }}
                    >
                      {config
                        ? t('重新选择备份位置', 'Choose location again')
                        : t('选择文件夹并开启自动备份', 'Enable folder backups')}
                    </button>
                  )}
                  {config && (
                    <>
                      {config.granted && (
                        <button
                          type="button"
                          disabled={section.busy}
                          onClick={() => void run(() => backupFolder('manual'))}
                        >
                          {t('立即备份到文件夹', 'Back up to folder')}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={section.busy}
                        onClick={() => void run(stopFolder)}
                      >
                        {t('关闭自动备份', 'Stop automatic backups')}
                      </button>
                    </>
                  )}
                </>
              ) : (
                <p>
                  {t('此浏览器请使用「生成备份」手动保存。', 'Use manual backup in this browser.')}
                </p>
              )}
              {pending && <p role="status">{t('处理中…', 'Working…')}</p>}
              {error && <p role="alert">{error}</p>}
            </details>
          )}
          <details name="backup-tools">
            <summary>
              {t('本机存储', 'Device storage')}
              <span>{health && health.level !== 'unknown' ? size(health.usage) : ''}</span>
            </summary>
            {health && health.level !== 'unknown' && (
              <p>
                {t('已用', 'Site usage')} {size(health.usage)} / {size(health.quota)}{' '}
                {t('（估算）', '(estimate)')}
              </p>
            )}
            <p>
              {health?.persistent === true
                ? t('浏览器已开启长期保留', 'Persistent storage granted')
                : health?.persistent === false
                  ? t('空间不足时，浏览器可能清理记录。', 'Best-effort storage')
                  : t('无法确认持久存储状态', 'Persistence unknown')}
            </p>
            {health?.persistent === false && navigator.storage?.persist && (
              <button
                type="button"
                disabled={section.busy}
                onClick={() => void run(() => requestProtection(true))}
              >
                {t('申请长期保留', 'Request persistence')}
              </button>
            )}
          </details>
        </>
      )}
      {view === 'restore' && !selected && (
        <ArchiveHistory
          t={t}
          selected={selected}
          loadCurrent={config?.granted ? currentHistory : undefined}
          onSelect={(file) => onSelect(file ?? null)}
          disabled={section.busy}
        />
      )}
    </div>
  );
}
