import { useEffect, useState, type FormEvent } from 'react';
import { SpaceField } from '../../../components/SpaceCredentials';
import { useAvatarLanguage } from '../../../hooks/useSharedLanguage';
import { activeSpace, checkSession } from '../../../services/spaceSession';
import { downloadBlob } from '../../../services/fileDownload';
import type { LegacyImport } from '../../../services/spaceMigration';

type Source = Awaited<ReturnType<typeof import('../../../services/spaceLegacy').detectLegacy>>;
interface Props {
  open: boolean;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  onOpen: () => void;
  onCancel: () => void;
  onMerged: () => void;
}

// Mounted only inside expanded privacy settings. The entry gate never inspects old records.
export function LegacySpaceImport({ open, busy, setBusy, onOpen, onCancel, onMerged }: Props) {
  const { t } = useAvatarLanguage();
  const [source, setSource] = useState<Source | 'unavailable'>('empty');
  const [password, setPassword] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [staged, setStaged] = useState<LegacyImport>();
  const [file, setFile] = useState<File>();
  const [error, setError] = useState('');
  useEffect(() => {
    let current = true;
    void import('../../../services/spaceLegacy')
      .then(({ detectLegacy }) => detectLegacy())
      .then((result) => {
        if (current) setSource(result);
      })
      .catch(() => {
        if (current) setSource('unavailable');
      });
    return () => {
      current = false;
    };
  }, []);
  if (source === 'empty') return null;
  if (source === 'unavailable')
    return (
      <p>
        {t(
          '无法核对本机旧资料，原件已保留。',
          'Older data could not be verified. Originals retained.',
        )}
      </p>
    );
  if (!open)
    return (
      <div>
        <button type="button" onClick={onOpen}>
          {t('导入本机旧资料', 'Import old records')}
        </button>
      </div>
    );

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const session = activeSpace();
    if (!session || busy) return;
    setBusy(true);
    setError('');
    try {
      const { stageLegacy, mergeLegacy } = await import('../../../services/spaceMigration');
      checkSession(session);
      if (!staged) {
        const snapshot = await stageLegacy(
          source === 'protected' ? { kind: source, password } : { kind: 'existing', confirmed },
        );
        checkSession(session);
        await downloadBlob(
          snapshot.blob,
          'vector-migration-' + new Date().toISOString().slice(0, 10) + '.json',
        );
        setPassword('');
        setStaged(snapshot);
      } else if (file) {
        await mergeLegacy(staged, file);
        checkSession(session);
        onMerged();
      }
    } catch (e) {
      const quota = e instanceof DOMException && e.name === 'QuotaExceededError';
      setError(
        quota
          ? t('本机空间不足，旧资料已保留。', 'Storage full. Original records retained.')
          : t(
              e instanceof Error && !(e instanceof SyntaxError) && /[\u4e00-\u9fa5]/.test(e.message)
                ? e.message
                : '请检查原口令、备份和本机存储。原件已保留。',
              'Check the original passphrase, file and storage. Original records retained.',
            ),
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} onChange={() => setError('')}>
      <fieldset disabled={busy}>
        {staged ? (
          <>
            <p>
              {t(
                '选择刚保存的备份。合并后保留原件。',
                'Select the backup you just saved. Originals will remain.',
              )}
            </p>
            <label className="space-pass-field">
              {t('选择备份文件', 'Backup file')}
              <input
                type="file"
                required
                accept=".json,application/json"
                onChange={(e) => setFile(e.target.files?.[0])}
              />
            </label>
          </>
        ) : source === 'protected' ? (
          <SpaceField
            t={t}
            name="space-old"
            label={t('原口令', 'Original passphrase')}
            value={password}
            onChange={setPassword}
            auto="current-password"
          />
        ) : (
          <label>
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            {t(
              '我确认本机未设口令的旧资料属于我',
              'These unprotected records on this device belong to me',
            )}
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="space-buttons">
          <button type="button" onClick={onCancel}>
            {t('取消', 'Cancel')}
          </button>
          <button
            type="submit"
            className="space-primary"
            disabled={staged ? !file : source === 'protected' ? !password : !confirmed}
          >
            {busy
              ? t('处理中…', 'Working…')
              : staged
                ? t('核对并合并', 'Verify and merge')
                : t('保存加密备份', 'Save encrypted backup')}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
