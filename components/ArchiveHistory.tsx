import { useRef, useState } from 'react';
import type { SpaceText } from './SpaceCredentials';

export function ArchiveHistory({
  t,
  onSelect,
  disabled = false,
  selected,
  loadCurrent,
}: {
  t: SpaceText;
  selected?: File;
  loadCurrent?: () => Promise<File[]>;
  onSelect: (file?: File) => void;
  disabled?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [versions, setVersions] = useState<File[]>();
  const [error, setError] = useState('');

  const [all, setAll] = useState(false);
  async function load(files?: File[]) {
    setError('');
    onSelect(undefined);
    setVersions(undefined);
    setAll(false);
    try {
      const { linkVersions } = await import('../services/folderArchive');
      const list = files ? linkVersions(files) : await loadCurrent!();
      if (!list.length) throw new Error();
      setVersions(list);
    } catch {
      setError(t('请选择完整的 VECTOR 备份文件夹。', 'Choose the complete VECTOR backup folder.'));
    }
  }
  // Keep manual archives and pre-operation checkpoints. Collapse older automatic versions only visually.
  const periods = new Set<string>();
  const options = versions?.filter((file) => {
    const [, time, kind] = file.name.split('-');
    if (all || kind !== 'daily') return true;
    const age = Math.max(0, Date.now() - Number(time)) / 86400000;
    const bucket =
      age < 7
        ? 'd' + Math.floor(age)
        : age < 35
          ? 'w' + Math.floor((age - 7) / 7)
          : age < 400
            ? 'm' + new Date(Number(time)).toISOString().slice(0, 7)
            : '';
    if (!bucket || periods.has(bucket)) return false;
    periods.add(bucket);
    return true;
  });
  return (
    <div className="archive-history">
      <input
        hidden
        disabled={disabled}
        type="file"
        ref={input}
        {...{ webkitdirectory: '' }}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          if (files.length) void load(files);
        }}
      />
      {loadCurrent && (
        <button type="button" disabled={disabled} onClick={() => void load()}>
          {t('查看历史版本', 'View history')}
        </button>
      )}
      <button type="button" disabled={disabled} onClick={() => input.current?.click()}>
        {loadCurrent
          ? t('其他文件夹', 'Other folder')
          : t('从备份文件夹选择版本', 'Choose a version from a folder')}
      </button>
      {options && (
        <>
          <select
            disabled={disabled}
            aria-label={t('历史版本', 'Backup history')}
            value={selected && options.includes(selected) ? String(options.indexOf(selected)) : ''}
            onChange={(e) => {
              const file = options[Number(e.target.value)];

              onSelect(file);
            }}
          >
            <option value="" disabled>
              {t('选择历史版本', 'Choose a version')}
            </option>
            {options.map((file, i) => {
              const [, date, kind] = file.name.split('-');
              return (
                <option key={file.webkitRelativePath || file.name} value={i}>
                  {new Date(Number(date)).toLocaleString()} ·{' '}
                  {kind === 'before'
                    ? t('操作前', 'Checkpoint')
                    : kind === 'manual'
                      ? t('手动', 'Manual')
                      : t('自动', 'Automatic')}
                </option>
              );
            })}
          </select>
          {versions && versions.length > options.length && (
            <button type="button" onClick={() => setAll(true)}>
              {t('全部版本', 'All versions')}
            </button>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
