import type { SpaceText } from './SpaceCredentials';

export type Mode =
  | 'checking'
  | 'error'
  | 'legacy'
  | 'create'
  | 'unlock'
  | 'recover'
  | 'save'
  | 'verify'
  | 'restore';

interface State {
  mode: Mode;
  restoring: boolean;
  reset: boolean;
  legacy: boolean;
  hasKey: boolean;
}

export function entryCopy(t: SpaceText, { mode, restoring, reset, legacy, hasKey }: State) {
  const titles: Record<Mode, [string, string]> = {
    checking: ['正在打开…', 'Opening…'],
    error: ['暂时无法打开', 'Unable to open'],
    legacy: ['保护本机旧资料', 'Protect existing data'],
    create: [
      restoring ? '设置新设备口令' : '创建私人空间',
      restoring ? 'Set a new passphrase' : 'Create private space',
    ],
    unlock: ['解锁私人空间', 'Unlock private space'],
    recover: ['重设口令', 'Reset passphrase'],
    save: reset
      ? ['保存新恢复密钥', 'Save your new recovery key']
      : ['保存恢复密钥', 'Save your recovery key'],
    verify: ['核对加密备份', 'Verify encrypted backup'],
    restore: ['从备份恢复', 'Restore from backup'],
  };
  const captions: Record<Mode, [string, string]> = {
    ...titles,
    create: hasKey
      ? ['查看恢复密钥', 'View recovery key']
      : restoring || legacy
        ? ['生成恢复密钥', 'Generate recovery key']
        : ['完成校准，签发恢复私钥', 'Generate recovery key'],
    recover: hasKey ? ['查看新密钥', 'View new key'] : ['生成新密钥', 'Generate new key'],
    unlock: ['解锁', 'Unlock'],
    legacy: ['设置新口令', 'Set a new passphrase'],
    save: reset
      ? ['更新并解锁', 'Reset and unlock']
      : legacy
        ? ['生成加密备份', 'Prepare backup']
        : restoring
          ? ['恢复私人空间', 'Restore space']
          : ['进入私人空间', 'Enter private space'],
    verify: ['验证并启用', 'Verify and use'],
    restore: ['检查备份', 'Check backup'],
  };
  const pending: Partial<Record<Mode, [string, string]>> = {
    unlock: ['正在解锁…', 'Unlocking…'],
    legacy: ['正在核对资料…', 'Checking records…'],
    recover: ['正在验证密钥…', 'Checking key…'],
    save: reset
      ? ['正在更新口令…', 'Updating passphrase…']
      : legacy
        ? ['正在生成备份…', 'Preparing backup…']
        : restoring
          ? ['正在恢复记录…', 'Restoring entries…']
          : ['正在进入…', 'Opening…'],
    verify: ['正在核对备份…', 'Verifying backup…'],
    restore: ['正在检查备份…', 'Checking backup…'],
  };

  const subtitles: Partial<Record<Mode, string>> = {
    create:
      restoring || legacy
        ? t('用新口令保护这台设备上的记录。', 'Protect the entries on this device.')
        : t('记录仅在当前浏览器中加密保存。', 'Your entries stay encrypted in this browser.'),
    save: reset
      ? t('更新后，旧密钥不再适用于本机。', 'Your old key will no longer unlock this space.')
      : t(
          '忘记口令时用它解锁，换设备还需备份。',
          'Unlock with this key. New devices also need a backup.',
        ),
  };

  const pendingText = pending[mode];
  return {
    title: t(...titles[mode]),
    subtitle: subtitles[mode],
    button: t(...captions[mode]),
    busy: pendingText ? t(...pendingText) : t('正在打开…', 'Opening…'),
  };
}
