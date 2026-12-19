import { useEffect, useState, type FormEvent } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useAvatarLanguage } from '../../../hooks/useSharedLanguage';
import { useLockVaultAction } from '../../../hooks/useVaultLock';
import { activeSpace, checkSession, legacyCheckpoint } from '../../../services/spaceSession';
import { LegacySpaceImport } from './LegacySpaceImport';
import { accountLocalStorage } from '../../../services/accountScope';
import { get } from '../../../services/accountIdb';
import {
  validPassphrase,
  generateRecoveryKey,
  SpaceCredentialError,
  verifySpaceCredential,
} from '../../../services/spaceKeys';
import {
  SpaceField,
  NewPassphraseFields,
  passphraseHint,
} from '../../../components/SpaceCredentials';
import { RecoveryKeyCard } from '../../../components/RecoveryKeyCard';
import '../../../components/privateSpace.css';

const immediate = 'vector:lock-on-hide';
type Action = 'password' | 'cleanup' | 'import' | null;

export function SpacePreferences() {
  const { t } = useAvatarLanguage();
  const lock = useLockVaultAction();
  const [expanded, expand] = useState(false);
  const [auto, setAuto] = useState(() => {
    try {
      return accountLocalStorage.getItem(immediate) === '1';
    } catch {
      return true;
    }
  });
  const [prior, setPrior] = useState<boolean>();
  const [mode, setMode] = useState<Action>(null);
  const [old, setOld] = useState('');
  const [pass, setPass] = useState('');
  const [repeat, setRepeat] = useState('');
  const [key, setKey] = useState('');
  const [file, setFile] = useState<File>();
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | SpaceCredentialError>('');
  const [notice, setNotice] = useState('');
  const session = activeSpace();
  useEffect(() => {
    let active = true;
    if (session)
      void get(legacyCheckpoint)
        .then((value) => {
          if (active) setPrior(!!value);
        })
        .catch(() => {
          if (active) setPrior(true);
        });
    return () => {
      active = false;
    };
  }, [session]);
  if (!session || !lock) return null;
  const reset = (next: Action = null) => {
    setMode(next);
    setError('');
    setNotice('');
    setFile(undefined);
    setOld('');
    setPass('');
    setRepeat('');
    setKey('');
    setConfirmed(false);
  };
  const change = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (mode === 'cleanup') {
        if (!file || !confirmed) return;
        const { removeVerifiedLegacyCopy } = await import('../../../services/spaceMigration');
        await removeVerifiedLegacyCopy(old, file);
        reset();
        setPrior(false);
        setNotice(t('已清理核对过的旧版副本。', 'Verified legacy copy removed.'));
        return;
      }
      if (!key) {
        if (!validPassphrase(pass)) throw new Error(passphraseHint(pass, t));
        if (pass === old)
          throw new Error(t('新口令不能与当前口令相同。', 'Choose a different passphrase.'));
        if (pass !== repeat)
          throw new Error(t('两次输入的口令不同。', 'Passphrases do not match.'));
        await verifySpaceCredential(session.slots, old);
        checkSession(session);
        setKey(generateRecoveryKey());
        return;
      }
      if (!confirmed) return;
      const { changeSpacePassphrase } = await import('../../../services/spaceDirectory');
      checkSession(session);
      await changeSpacePassphrase(session.slots, old, 'passphrase', pass, key);
      reset();
      lock();
    } catch (e) {
      if (mode === 'password' && !key && e instanceof SpaceCredentialError) {
        setError(e);
        return;
      }
      setError(
        e instanceof Error && /[\u4e00-\u9fa5]/.test(e.message)
          ? t(e.message, 'Check the passphrase, backup and local data. No change confirmed.')
          : t('请检查口令、备份和本机存储。', 'Check your passphrase, backup and local storage.'),
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <button
        type="button"
        className="avatar-settings-row"
        aria-expanded={expanded}
        aria-controls="space-settings"
        disabled={busy}
        onClick={() => {
          reset();
          expand(!expanded);
        }}
      >
        <span className="avatar-settings-row__copy">
          <strong>{t('隐私与口令', 'Privacy and passphrase')}</strong>
          <span>
            {prior
              ? t('旧版副本可能含明文', 'Old data may contain plaintext')
              : auto
                ? t('离开即锁定', 'Lock on leave')
                : t('闲置 5 分钟锁定', 'Locks after 5 minutes idle')}
          </span>
        </span>
        {expanded ? <ChevronDown size={18} aria-hidden /> : <ChevronRight size={18} aria-hidden />}
      </button>
      <section id="space-settings" className="space-preferences" hidden={!expanded}>
        {expanded && (
          <>
            {!mode && (
              <>
                <label>
                  <input
                    type="checkbox"
                    checked={auto}
                    onChange={(event) => {
                      const next = event.target.checked;
                      try {
                        accountLocalStorage.setItem(immediate, next ? '1' : '0');
                        setAuto(next);
                        setError('');
                      } catch {
                        setError(t('未能保存设置。', 'Could not save your preference.'));
                      }
                    }}
                  />
                  {t('切换到后台立即锁定', 'Lock when the page is hidden')}
                </label>
                <button type="button" onClick={() => reset('password')}>
                  {t('更换口令', 'Change passphrase')}
                </button>
                {prior && (
                  <div>
                    <p>
                      {t(
                        '确认记录和附件完整后，可单独清理本机的旧版副本。',
                        'Check all records and attachments before removing the old copy.',
                      )}
                    </p>
                    <button type="button" onClick={() => reset('cleanup')}>
                      {t('核对旧版副本', 'Review old copy')}
                    </button>
                  </div>
                )}
              </>
            )}
            {prior === false && (!mode || mode === 'import') && (
              <LegacySpaceImport
                key={mode ?? 'closed'}
                open={mode === 'import'}
                busy={busy}
                setBusy={setBusy}
                onOpen={() => reset('import')}
                onCancel={() => reset()}
                onMerged={() => {
                  reset();
                  setPrior(true);
                  setNotice(t('旧资料已合并，原件已保留。', 'Records merged. Originals retained.'));
                }}
              />
            )}
            {(mode === 'password' || mode === 'cleanup') && (
              <form onSubmit={change} onChange={() => setError('')}>
                <fieldset disabled={busy}>
                  {!key && (
                    <SpaceField
                      name="space-current"
                      label={t('当前口令', 'Current passphrase')}
                      verificationError={
                        error instanceof SpaceCredentialError
                          ? t('口令验证失败', 'Check the passphrase')
                          : undefined
                      }
                      value={old}
                      onChange={setOld}
                      auto="current-password"
                      t={t}
                    />
                  )}
                  {mode === 'password' && !key && (
                    <NewPassphraseFields
                      t={t}
                      pass={pass}
                      repeat={repeat}
                      setPass={setPass}
                      setRepeat={setRepeat}
                      change
                    />
                  )}
                  {mode === 'password' && key && (
                    <>
                      <p>
                        {t(
                          '更新后锁定所有页面。旧备份仍需原口令或密钥。',
                          'Updating locks all tabs. Older backups still need their original passphrase or key.',
                        )}
                      </p>
                      <RecoveryKeyCard testId="space-next-key" value={key} t={t} />
                      <label>
                        <input
                          type="checkbox"
                          checked={confirmed}
                          onChange={(event) => setConfirmed(event.target.checked)}
                        />
                        {t('已单独保存新密钥', 'I saved my new key separately')}
                      </label>
                    </>
                  )}
                  {mode === 'cleanup' && (
                    <>
                      <p>
                        {t(
                          '关闭其他旧版页面，选择迁移时保存的加密备份。清理后无法撤销。',
                          'Close older tabs and select the encrypted migration backup. Removal is permanent.',
                        )}
                      </p>
                      <label className="space-pass-field">
                        {t('迁移备份', 'Migration backup')}
                        <input
                          type="file"
                          required
                          accept=".json,application/json"
                          onChange={(event) => setFile(event.target.files?.[0])}
                        />
                      </label>
                      <label>
                        <input
                          type="checkbox"
                          checked={confirmed}
                          onChange={(event) => setConfirmed(event.target.checked)}
                        />
                        {t(
                          '已核对记录与附件，确认删除此设备的旧版 VECTOR 副本',
                          'I verified my records and media and want to remove the old VECTOR copy on this device',
                        )}
                      </label>
                    </>
                  )}
                  <div className="space-buttons">
                    <button type="button" onClick={() => reset()}>
                      {t('取消', 'Cancel')}
                    </button>
                    <button
                      type="submit"
                      className={mode === 'password' ? 'space-primary' : undefined}
                      disabled={
                        mode === 'cleanup'
                          ? !file || !confirmed || !old
                          : key
                            ? !confirmed
                            : !old || !validPassphrase(pass) || pass !== repeat
                      }
                    >
                      {busy
                        ? t('处理中…', 'Working…')
                        : mode === 'cleanup'
                          ? t('删除旧版副本', 'Remove old copy')
                          : key
                            ? t('更新并锁定', 'Update and lock')
                            : t('下一步', 'Next')}
                    </button>
                  </div>
                </fieldset>
              </form>
            )}
            {typeof error === 'string' && error && <p role="alert">{error}</p>}
            {notice && <p role="status">{notice}</p>}
          </>
        )}
      </section>
    </>
  );
}
