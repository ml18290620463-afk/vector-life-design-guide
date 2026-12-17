import type { DiaryEntry } from '../../../types';
import type { AvatarOntologySnapshot } from '../../../services/avatarOntologyStore';
import { archiveTags, type archiveRevisions } from '../../../services/avatarOntologyArchive';

interface AvatarMemoryChangesProps {
  changes: ReturnType<typeof archiveRevisions>;
  graph: AvatarOntologySnapshot;
  entries: DiaryEntry[];
  language: 'zh' | 'en';
  t: (zh: string, en?: string) => string;
  onSelectEntry?: (entryId: string) => void;
}

export function AvatarMemoryChanges({
  changes,
  graph,
  entries,
  language,
  t,
  onSelectEntry,
}: AvatarMemoryChangesProps) {
  return (
    <section aria-label={t('已确认的变化', 'Confirmed revisions')}>
      <p>
        {t(
          '仅展示你确认过的观点修订，不代表已经证明的成长。',
          'These are revisions you confirmed, not proof of growth.',
        )}
      </p>
      {changes.map((change) => (
        <article className="avatar-library__candidate" key={change.id}>
          <time>
            {new Date(change.at).toLocaleDateString(language === 'en' ? 'en-US' : 'zh-CN')}
          </time>
          <div className="avatar-library__revision-pair">
            <div>
              <strong>{t('此前看法', 'Before')}</strong>
              <p>{change.before}</p>
            </div>
            <div>
              <strong>{t('最新认识', 'Now')}</strong>
              <p>{change.after}</p>
            </div>
          </div>
          {archiveTags(graph, change.currentObjectId).length > 0 && (
            <p aria-label={t('关联标签', 'Related tags')}>
              {archiveTags(graph, change.currentObjectId)
                .map((tag) => `#${tag}`)
                .join(' · ')}
            </p>
          )}
          {graph.edges
            .filter((edge) => edge.type === 'EVIDENCED_BY' && edge.fromId === change.currentObjectId)
            .map((edge) => {
              const entry = entries.find((item) => item.id === edge.toId);
              return entry ? (
                <button
                  key={edge.id}
                  type="button"
                  disabled={!onSelectEntry}
                  onClick={() => onSelectEntry?.(entry.id)}
                >
                  {t('查看触发修订的原始记录', 'View source record')} ·{' '}
                  {new Date(entry.createdAt).toLocaleDateString(
                    language === 'en' ? 'en-US' : 'zh-CN',
                  )}
                </button>
              ) : null;
            })}
        </article>
      ))}
      {changes.length === 0 && (
        <p className="avatar-library__empty" role="status">
          {t('尚无已确认的观点修订。', 'No confirmed revisions yet.')}
        </p>
      )}
    </section>
  );
}
