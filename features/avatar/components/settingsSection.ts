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
      verifiedAt:
        Number.isFinite(value.verifiedAt) && value.verifiedAt > 0
          ? (value.verifiedAt as number)
          : undefined,
      generatedAt:
        Number.isFinite(value.generatedAt) && value.generatedAt > 0
          ? (value.generatedAt as number)
          : undefined,
    };
  } catch {
    return {};
  }
}

export type FolderState = { verifiedAt?: number; failure?: boolean; granted: boolean } | undefined;
export function backupSummary(
  manual: BackupStatus,
  folder: FolderState,
  t: (zh: string, en: string) => string,
  language: 'zh' | 'en',
) {
  if (folder && (folder.failure || !folder.granted))
    return t('自动备份中断', 'Automatic backup interrupted');
  const automatic = folder?.verifiedAt ?? 0;
  const latest = Math.max(manual.generatedAt ?? 0, automatic);
  if (!latest) return t('尚未备份', 'No backup yet');
  // A download may be verified days after it was generated. Never label the
  // generation time as the verification time, or a new download as verified.
  const verified =
    manual.verifiedAt && manual.verifiedAt >= latest && manual.checksum
      ? manual.verifiedAt
      : undefined;
  return (
    (latest === automatic
      ? t('自动备份已核验', 'Automatic backup verified')
      : verified
        ? t('备份已核验', 'Backup verified')
        : manual.checksum
          ? t('待核验', 'Awaiting verification')
          : t('上次生成备份', 'Last backup generated')) +
    ' · ' +
    backupTime(latest === automatic ? automatic : (verified ?? latest), language)
  );
}
