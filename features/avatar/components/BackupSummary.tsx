import type { VaultBackupInspection } from '../../../services/vaultBackupInspection';
import type { VaultBackupContentSummary } from '../../../services/vaultBackupSummary';

type Translate = (zh: string, en: string) => string;

export function BackupSummary({
  summary,
  includeMaterials = true,
  t,
}: {
  summary: VaultBackupContentSummary;
  includeMaterials?: boolean;
  t: Translate;
}) {
  return (
    <>
      <p>
        {t(
          `经历 ${summary.entries} · 补充 ${summary.supplements}`,
          `Entries ${summary.entries} · Supplements ${summary.supplements}`,
        )}
        {includeMaterials
          ? t(
              ` · 素材 ${summary.materials}（其中 ${summary.portableMaterials} 项已随备份保存）`,
              ` · Media ${summary.materials} (${summary.portableMaterials} embedded)`,
            )
          : ''}
      </p>
      <p>
        {t(
          `定向 ${summary.directions} · 推进 ${summary.progress} · 动态 ${summary.events}`,
          `Directions ${summary.directions} · Progress ${summary.progress} · Updates ${summary.events}`,
        )}
      </p>
      <p>
        {t(
          `已确认记忆 ${summary.confirmedMemories} · 对话 ${summary.conversations}`,
          `Confirmed memories ${summary.confirmedMemories} · Conversations ${summary.conversations}`,
        )}
      </p>
      <p>
        {t('未完成草稿：', 'Unfinished draft: ')}
        {summary.hasDraft ? t('包含', 'Included') : t('未包含', 'Not included')}
      </p>
    </>
  );
}

export function BackupInspectionPanel({
  inspection,
  language,
  t,
}: {
  inspection: VaultBackupInspection;
  language: 'zh' | 'en';
  t: Translate;
}) {
  return (
    <section
      className="avatar-reliability-inspection"
      aria-label={t('备份检查结果', 'Backup inspection')}
    >
      <p className="avatar-reliability-inspection__title">{t('备份资料范围', 'Backup contents')}</p>
      <p>
        {t('备份创建于：', 'Created: ')}
        {inspection.exportedAt
          ? new Date(inspection.exportedAt).toLocaleString(language === 'en' ? 'en-US' : 'zh-CN')
          : t('未知时间', 'Unknown time')}
      </p>
      {inspection.contentSummary && <BackupSummary summary={inspection.contentSummary} t={t} />}
      <p>{t('备份不含模型密钥和设备密码。', 'Excludes model keys and device passcode.')}</p>
      {inspection.contentSummary?.materialReferences.externalLink ? (
        <p>
          {t(
            '网页链接只保留地址；链接失效后无法由备份恢复网页内容。',
            'Web links store only URLs; expired pages cannot be restored from backups.',
          )}
        </p>
      ) : null}
    </section>
  );
}
