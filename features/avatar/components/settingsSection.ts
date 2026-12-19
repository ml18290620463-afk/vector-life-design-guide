import { accountLocalStorage } from '../../../services/accountScope';
import type { BackupStatus } from './BackupActions';
export interface SettingsSection {
  onRestore: (active: boolean) => void;
  busy: boolean;
  setBusy: (busy: boolean) => void;
}

export function backupTime(time: number, language: 'zh' | 'en') {
  return new Date(time).toLocaleString(language === 'zh' ? 'zh-CN' : 'en-US', {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}
export const backupStatusKey = (userId?: string | null) =>
  `vector:backup-status:v1:${userId ?? 'local'}`;
export function readBackupStatus(statusKey: string): BackupStatus {
  try {
    const value = JSON.parse(accountLocalStorage.getItem(statusKey) || '{}');
    if (!value || typeof value !== 'object') return {};
    return {
      checksum: typeof value.checksum === 'string' ? value.checksum : undefined,
      verifiedAt: typeof value.verifiedAt === 'number' ? value.verifiedAt : undefined,
      generatedAt:
        Number.isFinite(value.generatedAt) && value.generatedAt > 0
          ? (value.generatedAt as number)
          : undefined,
      drilledAt:
        Number.isFinite(value.drilledAt) && value.drilledAt > 0
          ? (value.drilledAt as number)
          : undefined,
      canRestore: typeof value.canRestore === 'boolean' ? (value.canRestore as boolean) : undefined,
    };
  } catch {
    return {};
  }
}

export type FolderState = { verifiedAt?: number; failure?: boolean; granted: boolean } | undefined;
export function backupSummary(
  manual: number | undefined,
  folder: FolderState,
  t: (zh: string, en: string) => string,
  language: 'zh' | 'en',
) {
  if (folder && (folder.failure || !folder.granted))
    return t('自动备份中断', 'Automatic backup interrupted');
  const automatic = folder?.verifiedAt ?? 0;
  const latest = Math.max(manual ?? 0, automatic);
  if (!latest) return t('尚未备份', 'No backup yet');
  return (
    (latest === automatic
      ? t('自动备份已核验', 'Automatic backup verified')
      : t('上次生成备份', 'Last backup generated')) +
    ' · ' +
    backupTime(latest, language)
  );
}
