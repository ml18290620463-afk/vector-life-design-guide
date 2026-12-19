import type { SpaceText } from './SpaceCredentials';

export type Mode = 'checking' | 'error' | 'create' | 'unlock' | 'recover' | 'save' | 'restore';

interface State {
  mode: Mode;
  restoring: boolean;
  reset: boolean;
  hasKey: boolean;
}

export function entryCopy(t: SpaceText, { mode, restoring, reset, hasKey }: State) {
  const titles: Record<Mode, [string, string]> = {
    checking: ['正在打开…', 'Opening…'],
    error: ['暂时无法打开', 'Unable to open'],
    create: [
      restoring ? '设置新设备口令' : '创建私人空间',
      restoring ? 'Set a new passphrase' : 'Create private space',
    ],
    unlock: ['解锁私人空间', 'Unlock private space'],
    recover: ['重设口令', 'Reset passphrase'],
    save: reset
      ? ['保存新恢复密钥', 'Save your new recovery key']
      : ['保存恢复密钥', 'Save your recovery key'],
    restore: ['从备份恢复', 'Restore from backup'],
  };
  const captions: Record<Mode, [string, string]> = {
    ...titles,
    create: hasKey
      ? ['查看恢复密钥', 'View recovery key']
      : restoring
        ? ['生成恢复密钥', 'Generate recovery key']
        : ['完成校准，签发恢复私钥', 'Generate recovery key'],
    recover: hasKey ? ['查看新密钥', 'View new key'] : ['生成新密钥', 'Generate new key'],
    unlock: ['解锁', 'Unlock'],
    save: reset
      ? ['保存密钥并解锁', 'Save key and unlock']
      : restoring
        ? ['保存密钥并恢复', 'Save key and restore']
        : ['保存密钥并进入', 'Save key and enter'],
    restore: ['检查备份', 'Check backup'],
  };
  const pending: Partial<Record<Mode, [string, string]>> = {
    unlock: ['正在解锁…', 'Unlocking…'],
    recover: ['正在验证密钥…', 'Checking key…'],
    save: reset
      ? ['正在更新口令…', 'Updating passphrase…']
      : restoring
        ? ['正在恢复记录…', 'Restoring entries…']
        : ['正在进入…', 'Opening…'],
    restore: ['正在检查备份…', 'Checking backup…'],
  };

  const subtitles: Partial<Record<Mode, string>> = {
    create: restoring
      ? t('用新口令保护这台设备上的记录。', 'Protect the entries on this device.')
      : t(
          '记录在本机浏览器中加密保存，请定期备份。',
          'Encrypted in this browser. Back up regularly.',
        ),
    save: reset
      ? t('更新后，旧密钥不再适用于本机。', 'Your old key will no longer unlock this space.')
      : t(
          '忘记口令时用它解锁，请单独保管。',
          'Keep this key separate in case you forget your passphrase.',
        ),
  };

  const pendingText = pending[mode];
  return {
    title: t(...titles[mode]),
    subtitle: subtitles[mode],
    button: t(...captions[mode]),
    busy: pendingText ? t(...pendingText) : t('正在打开…', 'Opening…'),
    copyAndEnter: reset
      ? t('复制并解锁', 'Copy and unlock')
      : restoring
        ? t('复制并恢复', 'Copy and restore')
        : t('复制并进入', 'Copy and enter'),
  };
}
