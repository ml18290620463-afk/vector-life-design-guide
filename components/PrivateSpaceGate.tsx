import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, Download, Globe2, Sparkles } from 'lucide-react';
import { useAppStore } from '../stores/appStore';
import {
  activeSpace,
  announceSpaceLock,
  type SpaceSession,
  type SpaceSlots,
} from '../services/spaceSession';
import {
  activateSpace,
  cancelStaging,
  changeSpacePassphrase,
  openSpace,
  prepareSpace,
  readDirectory,
} from '../services/spaceDirectory';
import { detectLegacy } from '../services/spaceLegacy';
import { generateRecoveryKey, validPassphrase, SpaceCredentialError } from '../services/spaceKeys';
import { usePrivateFormTimeout } from '../hooks/usePrivateFormTimeout';
import { downloadBlob } from '../services/fileDownload';
import type { Language } from '../types';
import { SpaceField, NewPassphraseFields, passphraseHint } from './SpaceCredentials';
import { RecoveryKeyCard } from './RecoveryKeyCard';
import { entryCopy, type Mode } from './spaceEntryCopy';
import { PassphraseLoop } from './PassphraseLoop';
import { SpaceOpening } from './SpaceOpening';
import '../styles/design-tokens.css';
import '../styles/silk-palette.css';
import './privateSpace.css';

type Legacy = Awaited<ReturnType<typeof detectLegacy>>;
type Staged = Awaited<ReturnType<typeof import('../services/spaceMigration').stageLegacy>>;
interface Props {
  language: Language;
  onSetLanguage: (language: Language) => void;
  onEnter: (session: SpaceSession, fresh: boolean) => void;
  onHome: () => void;
  onDemo: () => void;
  warning: boolean;
}

export default function PrivateSpaceGate({
  language,
  onSetLanguage,
  onEnter,
  onHome,
  onDemo,
  warning,
}: Props) {
  const t = (zh: string, en: string) => (language === 'zh' ? zh : en);
  const [mode, setMode] = useState<Mode>('checking');
  const [slots, setSlots] = useState<SpaceSlots>();
  const [legacy, setLegacy] = useState<Legacy>('empty');
  const [pass, setPass] = useState('');
  const [repeat, setRepeat] = useState('');
  const [old, setOld] = useState('');
  const [rescue, setRescue] = useState('');
  const [key, setKey] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | SpaceCredentialError>('');
  const [staged, setStaged] = useState<Staged>();
  const [file, setFile] = useState<File>();
  const [restoreCredential, setRestoreCredential] = useState('');
  const [restoring, setRestoring] = useState(false);
  const alive = useRef(false);
  const delivered = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const running = useRef(false);
  usePrivateFormTimeout(
    Boolean(pass || repeat || old || key || rescue || restoreCredential || file || staged),
    busy,
    onHome,
  );
  const cancelSession = () => {
    const current = activeSpace();
    if (current) cancelStaging(current);
    useAppStore.getState().setIsUnlocked(false);
  };
  useEffect(() => {
    alive.current = true;
    const root = document.documentElement;
    const hide = () => {
      root.dataset.privateHidden = 'true';
    };
    const conceal = () => {
      if (document.hidden) hide();
      else delete root.dataset.privateHidden;
    };
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) location.reload();
      else conceal();
    };
    document.addEventListener('visibilitychange', conceal);
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', restore);
    conceal();
    let ignore = false;
    void (async () => {
      if (!window.isSecureContext || !window.crypto?.subtle || !window.indexedDB)
        throw new Error('浏览器不支持本机加密。请使用 HTTPS 或本机安全地址。');
      const record = await readDirectory();
      const prior = record ? 'empty' : await detectLegacy();
      if (ignore) return;
      setSlots(record);
      setLegacy(prior);
      setMode(record ? 'unlock' : prior === 'empty' ? 'create' : 'legacy');
    })().catch((e) => {
      if (ignore) return;
      setMode('error');
      setError(e instanceof Error ? e.message : '暂时无法访问本机存储。');
    });
    return () => {
      ignore = true;
      document.removeEventListener('visibilitychange', conceal);
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', restore);
      delete root.dataset.privateHidden;
      alive.current = false;
      if (!delivered.current) cancelSession();
    };
  }, []);
  useEffect(() => {
    if (mode === 'checking') return;
    form.current?.querySelector('h1')?.focus({ preventScroll: true });
    if (window.scrollY) window.scrollTo(0, 0);
  }, [mode]);
  const enter = (session: SpaceSession, fresh: boolean) => {
    if (!alive.current) {
      cancelSession();
      return;
    }
    delivered.current = true;
    onEnter(session, fresh);
  };
  const go = (target: Mode) => {
    setError('');
    setAccepted(false);
    if (target === 'unlock' || target === 'restore') setKey('');
    setMode(target);
  };
  const back = () => {
    if (busy) return;
    if (mode === 'recover') {
      setRescue('');
      setPass('');
      setRepeat('');
      go('unlock');
      return;
    }
    if (mode === 'create' && restoring) {
      setRestoring(false);
      setFile(undefined);
      setRestoreCredential('');
      setPass('');
      setRepeat('');
      go('restore');
      return;
    }
    if (mode === 'create' && legacy !== 'empty') {
      setPass('');
      setRepeat('');
      setKey('');
      go('legacy');
      return;
    }
    if (mode === 'restore') {
      setFile(undefined);
      setRestoreCredential('');
      go('create');
      return;
    }
    if (mode === 'save') {
      // Keep the same key for this setup attempt, even when reviewing the passphrase.
      go(slots ? 'recover' : 'create');
      return;
    }
    cancelSession();
    onHome();
  };
  const finish = async () => {
    if (slots) {
      const next = await changeSpacePassphrase(slots, rescue, 'recovery', pass, key);
      announceSpaceLock(next.id);
      try {
        const channel = new BroadcastChannel('vector-space:' + next.id + ':lock');
        channel.postMessage('lock');
        channel.close();
      } catch {
        /* Other sessions also check the key directory on resume. */
      }
      enter(await openSpace(next, pass), false);
      return;
    }
    const session = await prepareSpace(pass, key);
    if (!alive.current) {
      cancelSession();
      return;
    }
    if (legacy !== 'empty' || restoring) {
      useAppStore.setState({ masterPassword: session.secret, isUnlocked: true });
      if (legacy !== 'empty') {
        const { stageLegacy } = await import('../services/spaceMigration');
        const prepared = await stageLegacy(old, pass);
        if (!alive.current) {
          cancelSession();
          return;
        }
        setStaged(prepared);
        setFile(undefined);
        go('verify');
        return;
      }
      if (!file) throw new Error('请选择备份文件。');
      const { openBackupFile, isEncryptedVaultBackup } =
        await import('../services/vaultBackupFile');
      const backups: typeof import('../services/vaultBackup') =
        await import('../services/vaultBackup');
      const raw: unknown = JSON.parse(await file.text());
      const { value, sourcePassword } = isEncryptedVaultBackup(raw)
        ? await openBackupFile(raw, restoreCredential)
        : { value: raw, sourcePassword: undefined };
      backups.validateVaultBackup(value);
      const drill = await backups.drillVaultBackupRestore(
        value,
        'replace',
        'local-user',
        sourcePassword,
      );
      if (!drill.canRestore) throw new Error('恢复检查未通过。');
      const restored = await backups.importVaultBackup(
        value,
        'replace',
        'local-user',
        sourcePassword,
      );
      if (restored.totalAfter !== value.entryCount)
        throw new Error('还原后数量不符，未切换私人空间。');
    }
    if (!alive.current || (await detectLegacy()) !== 'empty')
      throw new Error('本机资料已变化，请重新打开。');
    await activateSpace(session);
    enter(session, !restoring);
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError('');
    try {
      if (mode === 'unlock' && slots) {
        enter(await openSpace(slots, pass), false);
      } else if (mode === 'legacy') {
        if (!accepted) throw new Error('请确认这是你本人的资料与可信设备。');
        const { verifyLegacy } = await import('../services/spaceMigration');
        await verifyLegacy(old);
        go('create');
      } else if (mode === 'restore') {
        if (!file) throw new Error('请选择备份文件。');
        const { inspectVaultBackup } = await import('../services/vaultBackupInspection');
        const info = await inspectVaultBackup(JSON.parse(await file.text()), restoreCredential);
        if (info.needsPassword) throw new Error('请输入备份时的口令或恢复密钥。');
        setRestoring(true);
        go('create');
      } else if (mode === 'create' || mode === 'recover') {
        if (!validPassphrase(pass)) throw new Error(passphraseHint(pass, t));
        if (pass !== repeat) throw new Error(t('两次输入不一致。', 'Passphrases do not match.'));
        if (mode === 'recover' && slots) {
          const { unlockSpaceKeys } = await import('../services/spaceKeys');
          (await unlockSpaceKeys(slots, rescue, 'recovery')).destroy();
        }
        if (!key) setKey(generateRecoveryKey());
        go('save');
      } else if (mode === 'save' && accepted) {
        await finish();
      } else if (mode === 'verify' && staged && file) {
        const { digest, confirmStagedSpace } = await import('../services/spaceMigration');
        if ((await digest(await file.arrayBuffer())) !== staged.fileHash)
          throw new Error('文件不匹配，请重新选择刚保存的加密备份。');
        await confirmStagedSpace(staged.fingerprint);
        const session = activeSpace();
        if (!session || !alive.current) throw new Error('请重新开始。');
        await activateSpace(session);
        enter(session, false);
      }
    } catch (e) {
      if (mode !== 'verify' || !activeSpace()) cancelSession();
      if (mode === 'verify' && !activeSpace()) {
        setStaged(undefined);
        go('error');
      }
      if ((mode === 'unlock' || mode === 'recover') && e instanceof SpaceCredentialError) {
        setError(e);
        return;
      }
      const quota = e instanceof DOMException && e.name === 'QuotaExceededError';
      setError(
        quota
          ? t(
              '本机空间不足。请腾出空间后重试，保留网站数据。',
              'Storage full. Free space without clearing website data.',
            )
          : language === 'zh' &&
              e instanceof Error &&
              !(e instanceof SyntaxError) &&
              /[\u4e00-\u9fa5]/.test(e.message)
            ? e.message
            : t(
                '暂时无法完成。请检查口令、文件和本机存储，原资料已保留。',
                'Check the credential, file and available storage. Original data retained.',
              ),
      );
    } finally {
      running.current = false;
      setBusy(false);
    }
  };
  if (mode === 'checking') return <SpaceOpening language={language} />;
  const newPass = mode === 'create' || mode === 'recover';
  const firstSetup = mode === 'create' && legacy === 'empty' && !restoring;
  const copy = entryCopy(t, {
    mode,
    restoring,
    reset: !!slots,
    legacy: legacy !== 'empty',
    hasKey: !!key,
  });
  const confirmation = (label: string) => (
    <label className="space-accept">
      <input
        type="checkbox"
        data-testid="space-confirm"
        checked={accepted}
        onChange={(e) => setAccepted(e.target.checked)}
      />
      <span>{label}</span>
    </label>
  );
  return (
    <main className="space-screen" lang={language === 'zh' ? 'zh-CN' : 'en'}>
      <form
        className="space-form"
        ref={form}
        onSubmit={submit}
        onChange={() => setError('')}
        aria-busy={busy}
        data-mode={mode}
        data-first-setup={firstSetup || undefined}
      >
        <div className="space-tools">
          <button type="button" disabled={busy} onClick={back} aria-label={t('返回', 'Back')}>
            <ArrowLeft aria-hidden size={20} />
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onSetLanguage(language === 'zh' ? 'en' : 'zh')}
          >
            <Globe2 size={15} aria-hidden />
            {t('EN', '中文')}
          </button>
        </div>
        <div className="space-content">
          <header className="space-heading">
            <h1 tabIndex={-1}>{copy.title}</h1>
            {copy.subtitle && <p>{copy.subtitle}</p>}
          </header>
          <div className="space-panel">
            {warning && mode === 'unlock' && (
              <p role="alert">
                {t('部分修改可能未保存，解锁后请检查。', 'Some changes may not have been saved.')}
              </p>
            )}
            <fieldset disabled={busy}>
              {mode === 'legacy' && (
                <>
                  <p>
                    {t(
                      '核对加密备份后再切换，原资料会保留。',
                      'Originals stay in place after you verify the backup.',
                    )}
                  </p>
                  {legacy === 'protected' ? (
                    <SpaceField
                      t={t}
                      name="space-old"
                      label={t('原口令', 'Existing passphrase')}
                      value={old}
                      onChange={setOld}
                      auto="current-password"
                    />
                  ) : (
                    <p>
                      {t(
                        '旧资料没有口令，无法自动确认归属。',
                        'These records have no passphrase. Ownership cannot be verified automatically.',
                      )}
                    </p>
                  )}
                  {confirmation(
                    t('我确认这是我的资料和可信设备', 'These are my records on a trusted device'),
                  )}
                </>
              )}
              {mode === 'recover' && (
                <SpaceField
                  t={t}
                  name="space-rescue"
                  label={t('恢复密钥', 'Recovery key')}
                  verificationError={
                    error instanceof SpaceCredentialError
                      ? t('密钥验证失败', 'Check the key')
                      : undefined
                  }
                  value={rescue}
                  onChange={setRescue}
                  auto="off"
                />
              )}
              {mode === 'unlock' && (
                <SpaceField
                  t={t}
                  name="space-pass"
                  id="master-password-input"
                  label={t('口令', 'Passphrase')}
                  verificationError={
                    error instanceof SpaceCredentialError
                      ? t('口令验证失败', 'Check the passphrase')
                      : undefined
                  }
                  value={pass}
                  onChange={setPass}
                  auto="current-password"
                />
              )}
              {newPass && (
                <>
                  <NewPassphraseFields
                    t={t}
                    pass={pass}
                    repeat={repeat}
                    setPass={setPass}
                    setRepeat={setRepeat}
                    change={!firstSetup}
                  />
                  <PassphraseLoop pass={pass} repeat={repeat} t={t} />
                </>
              )}
              {mode === 'save' && (
                <>
                  <RecoveryKeyCard value={key} t={t} />
                  <p className="space-key-note">
                    {t(
                      '口令和密钥都丢失后，记录将无法恢复。',
                      'Losing both your key and passphrase means losing access.',
                    )}
                  </p>
                  {confirmation(t('我已单独保存恢复密钥', 'I saved the key separately.'))}
                </>
              )}
              {mode === 'verify' && staged && (
                <>
                  <p>
                    {t(
                      '保存备份后，重新选择该文件核对。',
                      'Save your backup and select it again to verify.',
                    )}{' '}
                    · {staged.count} {t('条记录', 'records')}
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      void downloadBlob(
                        staged.blob,
                        'vector-migration-' + new Date().toISOString().slice(0, 10) + '.json',
                      )
                    }
                  >
                    <Download aria-hidden size={16} />
                    {t('保存加密备份', 'Save encrypted backup')}
                  </button>
                </>
              )}
              {(mode === 'verify' || mode === 'restore') && (
                <label className="space-field">
                  {t('选择备份文件', 'Backup file')}
                  <input
                    type="file"
                    accept=".json,application/json"
                    onChange={(e) => setFile(e.target.files?.[0])}
                  />
                </label>
              )}
              {mode === 'restore' && (
                <SpaceField
                  t={t}
                  name="space-backup"
                  label={t('备份时的口令或恢复密钥', 'Backup passphrase or recovery key')}
                  value={restoreCredential}
                  onChange={setRestoreCredential}
                  auto="off"
                  required={false}
                />
              )}
              {typeof error === 'string' && error && <p role="alert">{error}</p>}
              {mode === 'error' ? (
                <button type="button" onClick={() => location.reload()}>
                  {t('重新打开', 'Retry')}
                </button>
              ) : (
                <button
                  className="space-primary"
                  type="submit"
                  data-testid="space-submit"
                  disabled={
                    (newPass && (!validPassphrase(pass) || pass !== repeat)) ||
                    (mode === 'recover' && !rescue.trim()) ||
                    (mode === 'unlock' && !pass) ||
                    ((mode === 'save' || mode === 'legacy') && !accepted) ||
                    ((mode === 'verify' || mode === 'restore') && !file)
                  }
                >
                  {firstSetup && <Sparkles size={16} aria-hidden />}
                  {busy ? copy.busy : copy.button}
                </button>
              )}
            </fieldset>
          </div>
          <div className="space-links" inert={busy}>
            {mode === 'unlock' && (
              <button
                type="button"
                onClick={() => {
                  setPass('');
                  go('recover');
                }}
              >
                {t('忘记口令', 'Forgot passphrase')}
              </button>
            )}
            {firstSetup && (
              <button
                type="button"
                onClick={() => {
                  setPass('');
                  setRepeat('');
                  go('restore');
                }}
              >
                {t('从备份恢复', 'Restore backup')}
              </button>
            )}
            {['unlock', 'legacy', 'create', 'error'].includes(mode) && (
              <button type="button" onClick={onDemo}>
                {t('体验演示数据', 'Try demo')}
              </button>
            )}
          </div>
        </div>
      </form>
    </main>
  );
}
