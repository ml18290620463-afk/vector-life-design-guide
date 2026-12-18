import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ChevronLeft, Copy, Download } from 'lucide-react';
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
import { generateRecoveryKey, validPassphrase } from '../services/spaceKeys';
import { usePrivateFormTimeout } from '../hooks/usePrivateFormTimeout';
import { downloadBlob } from '../services/fileDownload';
import type { Language } from '../types';
import './privateSpace.css';

type Mode =
  | 'checking'
  | 'error'
  | 'legacy'
  | 'create'
  | 'unlock'
  | 'recover'
  | 'save'
  | 'verify'
  | 'restore';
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
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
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
    if (mode !== 'checking') form.current?.querySelector('h1')?.focus({ preventScroll: true });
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
    setCopied(false);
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
    if (mode === 'restore') {
      setFile(undefined);
      setRestoreCredential('');
      go('create');
      return;
    }
    if (mode === 'save') {
      setKey('');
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
        if (!validPassphrase(pass))
          throw new Error(
            t(
              '口令至少 12 个字符，避免重复字符或以 VECTOR- 开头。',
              'Use 12+ characters with some variety. Avoid the VECTOR- prefix.',
            ),
          );
        if (pass !== repeat)
          throw new Error(t('两次输入的口令不同。', 'Passphrases do not match.'));
        if (mode === 'recover' && slots) {
          const { unlockSpaceKeys } = await import('../services/spaceKeys');
          (await unlockSpaceKeys(slots, rescue, 'recovery')).destroy();
        }
        setKey(generateRecoveryKey());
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
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(key);
      setCopied(true);
    } catch {
      setError(t('请长按密钥手动复制。', 'Select the key and copy it manually.'));
    }
  };
  const titles: Record<Mode, [string, string]> = {
    checking: ['正在检查本机存储', 'Checking local storage'],
    error: ['暂时无法打开', 'Unable to open'],
    legacy: ['保护本机旧资料', 'Protect existing data'],
    create: [
      restoring ? '设置新设备口令' : '创建私人空间',
      restoring ? 'Set a new passphrase' : 'Create private space',
    ],
    unlock: ['解锁私人空间', 'Unlock private space'],
    recover: ['重设口令', 'Reset passphrase'],
    save: ['保存恢复密钥', 'Save your recovery key'],
    verify: ['核对加密备份', 'Verify encrypted backup'],
    restore: ['从备份恢复', 'Restore from backup'],
  };
  const captions: Record<Mode, [string, string]> = {
    ...titles,
    create: ['下一步', 'Next'],
    recover: ['下一步', 'Next'],
    unlock: ['解锁', 'Unlock'],
    legacy: ['确认并保护', 'Continue'],
    save: slots
      ? ['更新并解锁', 'Reset and unlock']
      : legacy !== 'empty'
        ? ['生成加密备份', 'Prepare backup']
        : restoring
          ? ['恢复私人空间', 'Restore space']
          : ['进入私人空间', 'Enter private space'],
    verify: ['验证并启用', 'Verify and use'],
    restore: ['检查备份', 'Check backup'],
  };
  const field = (
    label: string,
    value: string,
    onChange: (v: string) => void,
    name: string,
    auto = 'new-password',
  ) => (
    <label className="space-field">
      {label}
      <input
        required
        name={name}
        id={name === 'space-pass' && mode === 'unlock' ? 'master-password-input' : name}
        data-testid={name}
        placeholder={
          name === 'space-pass' && mode === 'unlock' ? t('输入口令', 'Enter passphrase') : undefined
        }
        type="password"
        value={value}
        autoComplete={auto}
        onChange={(e) => onChange(e.target.value)}
        maxLength={512}
        spellCheck={false}
        autoCapitalize="none"
      />
    </label>
  );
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
      <form className="space-form" ref={form} onSubmit={submit} aria-busy={busy}>
        <div className="space-tools">
          <button type="button" disabled={busy} onClick={back}>
            <ChevronLeft aria-hidden size={16} />
            {t('返回', 'Back')}
          </button>
          <button type="button" onClick={() => onSetLanguage(language === 'zh' ? 'en' : 'zh')}>
            {t('EN', '中文')}
          </button>
        </div>
        <h1 tabIndex={-1}>{t(...titles[mode])}</h1>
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
                  '请在本人的可信设备上操作。旧资料会保留，核对加密备份后才会切换。',
                  'Use your own trusted device. Originals remain until you choose to remove them.',
                )}
              </p>
              {legacy === 'protected' ? (
                field(
                  t('原口令', 'Existing passphrase'),
                  old,
                  setOld,
                  'space-old',
                  'current-password',
                )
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
          {mode === 'create' && (
            <p>
              {t(
                '资料仅保存在此浏览器。请使用至少 12 个字符的独立口令。',
                'Stored only in this browser. Use a unique passphrase of at least 12 characters.',
              )}
            </p>
          )}
          {mode === 'recover' &&
            field(t('恢复密钥', 'Recovery key'), rescue, setRescue, 'space-rescue', 'off')}
          {(mode === 'create' || mode === 'unlock' || mode === 'recover') &&
            field(
              mode === 'unlock' ? t('口令', 'Passphrase') : t('设置口令', 'New passphrase'),
              pass,
              setPass,
              'space-pass',
              mode === 'unlock' ? 'current-password' : 'new-password',
            )}
          {(mode === 'create' || mode === 'recover') &&
            field(t('确认口令', 'Confirm passphrase'), repeat, setRepeat, 'space-repeat')}
          {mode === 'save' && (
            <>
              <p>
                {t(
                  '忘记口令时可用它解锁。换设备还需要备份文件，请分开保管。',
                  'Use this key if you forget your passphrase. A new device also needs your backup. Keep them apart.',
                )}
              </p>
              <div className="space-key">
                <code data-testid="space-key">{key}</code>
                <button type="button" onClick={() => void copy()}>
                  <Copy size={15} aria-hidden />
                  {copied ? t('已复制', 'Copied') : t('复制密钥', 'Copy key')}
                </button>
              </div>
              {confirmation(
                t(
                  '已单独保存，知道两者都丢失将无法恢复',
                  'I saved the key. Losing both credentials means losing access.',
                ),
              )}
            </>
          )}
          {mode === 'verify' && staged && (
            <>
              <p>
                {t(
                  '已通过恢复预检。保存文件，再选中它进行核对。',
                  'Restore check passed. Save the file and select it again to verify.',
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
            <label className="space-field">
              {t('备份时的口令或恢复密钥', 'Backup passphrase or recovery key')}
              <input
                type="password"
                autoComplete="off"
                value={restoreCredential}
                onChange={(e) => setRestoreCredential(e.target.value)}
              />
            </label>
          )}
          {error && (
            <p role="alert" className="master-unlock-message">
              {error}
            </p>
          )}
          {mode === 'error' ? (
            <button type="button" onClick={() => location.reload()}>
              {t('重新打开', 'Retry')}
            </button>
          ) : (
            mode !== 'checking' && (
              <button
                className="space-primary"
                type="submit"
                data-testid="space-submit"
                disabled={
                  ((mode === 'save' || mode === 'legacy') && !accepted) ||
                  ((mode === 'verify' || mode === 'restore') && !file)
                }
              >
                {busy ? t('正在处理…', 'Working…') : t(...captions[mode])}
              </button>
            )
          )}
          <div className="space-links">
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
            {mode === 'create' && legacy === 'empty' && !restoring && (
              <button type="button" onClick={() => go('restore')}>
                {t('从备份恢复', 'Restore backup')}
              </button>
            )}
            {['unlock', 'legacy', 'create', 'error'].includes(mode) && (
              <button type="button" onClick={onDemo}>
                {t('体验演示数据', 'Try demo')}
              </button>
            )}
          </div>
        </fieldset>
      </form>
    </main>
  );
}
