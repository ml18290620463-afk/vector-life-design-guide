import { useEffect, useState, type FormEvent } from 'react';
import { ChevronDown, ChevronRight, Copy } from 'lucide-react';
import { useAvatarLanguage } from '../../../hooks/useSharedLanguage';
import { useLockVaultAction } from '../../../hooks/useVaultLock';
import { activeSpace, checkSession } from '../../../services/spaceSession';
import { accountLocalStorage } from '../../../services/accountScope';
import { get } from '../../../services/accountIdb';
import '../../../components/privateSpace.css';

const immediate = 'vector:lock-on-hide';
type Action = 'password' | 'cleanup' | null;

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
  const [prior, setPrior] = useState(false);
  const [mode, setMode] = useState<Action>(null);
  const [old, setOld] = useState('');
  const [pass, setPass] = useState('');
  const [repeat, setRepeat] = useState('');
  const [key, setKey] = useState('');
  const [copied, setCopied] = useState(false);
  const [file, setFile] = useState<File>();
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const session = activeSpace();
  useEffect(() => {
    let active = true;
    if (session)
      void get('vector-prior-copy-v1')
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
    setCopied(false);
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
      const { validPassphrase, generateRecoveryKey, verifySpaceCredential } =
        await import('../../../services/spaceKeys');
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
        if (!validPassphrase(pass) || pass === old)
          throw new Error(
            t(
              '请使用至少 12 个字符的新口令，避免重复字符和 VECTOR- 前缀。',
              'Use a different passphrase of at least 12 characters. Avoid repetition and the VECTOR- prefix.',
            ),
          );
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
      setError(
        e instanceof Error && /[\u4e00-\u9fa5]/.test(e.message)
          ? t(e.message, 'Check the passphrase, backup and local data. No change confirmed.')
          : t('请检查口令、备份和本机存储。', 'Check your passphrase, backup and local storage.'),
      );
    } finally {
      setBusy(false);
    }
  };
  const field = (
    label: string,
    value: string,
    update: (value: string) => void,
    current = false,
  ) => (
    <label className="space-pass-field">
      {label}
      <input
        type="password"
        autoComplete={current ? 'current-password' : 'new-password'}
        required
        maxLength={512}
        value={value}
        onChange={(e) => update(e.target.value)}
      />
    </label>
  );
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
            {mode && (
              <form onSubmit={change}>
                <fieldset disabled={busy}>
                  {!key && field(t('当前口令', 'Current passphrase'), old, setOld, true)}
                  {mode === 'password' && !key && (
                    <>
                      {field(t('新口令', 'New passphrase'), pass, setPass)}
                      {field(t('确认新口令', 'Confirm new passphrase'), repeat, setRepeat)}
                    </>
                  )}
                  {mode === 'password' && key && (
                    <>
                      <p>
                        {t(
                          '保存新恢复密钥。更新后将锁定所有标签页。旧备份仍需要原来的口令或密钥。',
                          'Save your new recovery key. Updating locks all tabs. Earlier backups still need their original credentials.',
                        )}
                      </p>
                      <div className="space-key">
                        <code data-testid="space-next-key">{key}</code>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(key);
                              setCopied(true);
                            } catch {
                              setError(
                                t('请手动复制密钥。', 'Select the key to copy it manually.'),
                              );
                            }
                          }}
                        >
                          <Copy size={15} aria-hidden />
                          {copied ? t('已复制', 'Copied') : t('复制密钥', 'Copy key')}
                        </button>
                      </div>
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
                      disabled={mode === 'cleanup' ? !file || !confirmed : !!key && !confirmed}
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
            {error && <p role="alert">{error}</p>}
            {notice && <p role="status">{notice}</p>}
          </>
        )}
      </section>
    </>
  );
}
