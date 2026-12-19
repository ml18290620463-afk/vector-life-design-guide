import { ArchiveHistory } from './ArchiveHistory';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Copy, Download, Sparkles } from 'lucide-react';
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
import { generateRecoveryKey, validPassphrase, SpaceCredentialError } from '../services/spaceKeys';
import { usePrivateFormTimeout } from '../hooks/usePrivateFormTimeout';
import { saveRecoveryKey, type KeySaveMethod } from '../services/recoveryKeySave';
import type { Language } from '../types';
import { SpaceField, NewPassphraseFields, passphraseHint } from './SpaceCredentials';
import { entryCopy, type Mode } from './spaceEntryCopy';
import { PassphraseLoop } from './PassphraseLoop';
import { SpaceOpening } from './SpaceOpening';
import '../styles/design-tokens.css';
import '../styles/silk-palette.css';
import './privateSpace.css';

interface Props {
  language: Language;
  onEnter: (session: SpaceSession, fresh: boolean) => void;
  onHome: () => void;
  onDemo: () => void;
  warning: boolean;
}

export default function PrivateSpaceGate({ language, onEnter, onHome, onDemo, warning }: Props) {
  const t = (zh: string, en: string) => (language === 'zh' ? zh : en);
  const [mode, setMode] = useState<Mode>('checking');
  const [slots, setSlots] = useState<SpaceSlots>();
  const [pass, setPass] = useState('');
  const [repeat, setRepeat] = useState('');
  const [rescue, setRescue] = useState('');
  const [key, setKey] = useState('');
  const [keySaved, setKeySaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | SpaceCredentialError>('');
  const [file, setFile] = useState<File>();
  const [restoreCredential, setRestoreCredential] = useState('');
  const [restoring, setRestoring] = useState(false);
  const alive = useRef(false);
  const delivered = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const running = useRef(false);
  const saving = useRef<AbortController | null>(null);
  usePrivateFormTimeout(
    Boolean(pass || repeat || key || rescue || restoreCredential || file),
    busy && (mode !== 'save' || keySaved),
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
      else if (!delivered.current) delete root.dataset.privateHidden;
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
      if (ignore) return;
      setSlots(record);
      setMode(record ? 'unlock' : 'create');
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
      // Once handed off, only the vault lock may reveal the workspace.
      if (!delivered.current) delete root.dataset.privateHidden;
      alive.current = false;
      saving.current?.abort();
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
    setKeySaved(false);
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
    if (restoring) {
      useAppStore.setState({ masterPassword: session.secret, isUnlocked: true });
      if (!file) throw new Error('请选择备份文件。');
      const backups: typeof import('../services/vaultBackup') =
        await import('../services/vaultBackup');
      const { value, sourcePassword } = await (
        await import('../services/folderArchive')
      ).openSelection(file, restoreCredential);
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
    if (!alive.current) {
      cancelSession();
      return;
    }
    await activateSpace(session);
    enter(session, !restoring);
  };
  const submit = async (method?: KeySaveMethod) => {
    if (running.current || (mode === 'save' && !method)) return;
    running.current = true;
    setBusy(true);
    setError('');
    try {
      if (mode === 'unlock' && slots) {
        enter(await openSpace(slots, pass), false);
      } else if (mode === 'restore') {
        if (!file) throw new Error('请选择备份文件。');
        const info = await (
          await import('../services/folderArchive')
        ).inspectSelection(file, restoreCredential);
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
      } else if (mode === 'save' && method) {
        if (!keySaved) {
          saving.current = new AbortController();
          try {
            await saveRecoveryKey(key, method, t, saving.current.signal);
          } catch (error) {
            if (error instanceof DOMException && error.name === 'AbortError') return;
            setError(
              method === 'copy'
                ? t('无法复制，请保存密钥图片。', 'Could not copy. Save the key image instead.')
                : t('图片未保存，请重试或复制密钥。', 'Could not save. Try again or copy the key.'),
            );
            return;
          } finally {
            saving.current = null;
          }
          if (!alive.current) return;
          setKeySaved(true);
        }
        await finish();
      }
    } catch (e) {
      cancelSession();
      if (mode === 'save' && !slots) {
        // Another tab may have finished first. A second attempt must never overwrite it.
        const existing = await readDirectory().catch(() => undefined);
        if (existing && alive.current) {
          setSlots(existing);
          setPass('');
          setRepeat('');
          setFile(undefined);
          setRestoreCredential('');
          setRestoring(false);
          go('unlock');
          setError(
            t(
              '另一页面已创建私人空间，请使用该口令解锁。',
              'Another tab created the space. Use its passphrase to unlock.',
            ),
          );
          return;
        }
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
      if (!delivered.current) {
        running.current = false;
        setBusy(false);
      }
    }
  };
  if (mode === 'checking') return <SpaceOpening language={language} />;
  const newPass = mode === 'create' || mode === 'recover';
  const firstSetup = mode === 'create' && !restoring;
  const copy = entryCopy(t, {
    mode,
    restoring,
    reset: !!slots,
    hasKey: !!key,
  });
  return (
    <main className="space-screen" lang={language === 'zh' ? 'zh-CN' : 'en'}>
      <form
        className="space-form"
        ref={form}
        onSubmit={(event) => {
          event.preventDefault();
          if (mode !== 'save') void submit();
        }}
        onChange={() => setError('')}
        aria-busy={busy}
        data-mode={mode}
        data-first-setup={firstSetup || undefined}
      >
        <div className="space-tools">
          <button type="button" disabled={busy} onClick={back} aria-label={t('返回', 'Back')}>
            <ArrowLeft aria-hidden size={20} />
          </button>
        </div>
        <div className="space-content" key={mode} data-step={mode}>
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
                <div className="space-key">
                  <code data-testid="space-key" dir="ltr">
                    {key}
                  </code>
                </div>
              )}
              {mode === 'restore' && (
                <label className="space-field">
                  {t('选择备份文件', 'Backup file')}
                  <input
                    type="file"
                    accept=".json,application/json"
                    onChange={(e) => {
                      setFile(e.target.files?.[0]);
                      setError('');
                      setRestoreCredential('');
                    }}
                  />
                </label>
              )}
              {mode === 'restore' && (
                <ArchiveHistory
                  t={t}
                  selected={file}
                  onSelect={(f) => {
                    const input = form.current?.querySelector<HTMLInputElement>(
                      'input[type=file]:not([webkitdirectory])',
                    );
                    if (input) input.value = '';
                    setFile(f);
                    setError('');
                    setRestoreCredential('');
                  }}
                />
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
              ) : mode === 'save' ? (
                <button
                  className="space-primary"
                  type="button"
                  data-testid="space-submit"
                  onClick={() => void submit('image')}
                >
                  {!keySaved && <Download size={16} aria-hidden />}
                  {busy
                    ? keySaved
                      ? copy.busy
                      : t('正在保存…', 'Saving…')
                    : keySaved
                      ? t('重试进入', 'Retry')
                      : copy.button}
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
                    (mode === 'restore' && !file)
                  }
                >
                  {firstSetup && <Sparkles size={16} aria-hidden />}
                  {busy ? copy.busy : copy.button}
                </button>
              )}
            </fieldset>
          </div>
          <div className="space-links" inert={busy}>
            {mode === 'save' && !keySaved && (
              <button
                type="button"
                data-testid="space-copy"
                disabled={busy}
                onClick={() => void submit('copy')}
              >
                <Copy size={15} aria-hidden />
                {copy.copyAndEnter}
              </button>
            )}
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
            {['unlock', 'create', 'error'].includes(mode) && (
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
