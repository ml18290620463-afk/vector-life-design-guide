import { useLayoutEffect, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import type { Reading } from '../../../services/avatarReadings';
import { useAvatarLanguage } from '../../../hooks/useSharedLanguage';

// A transient view of verified excerpts. It never creates a chat turn or a memory.
interface EvidenceProps {
  reading?: Reading;
  onSelectEntry?: (id: string) => void;
}

export function AvatarReadingEvidence({ id, ...props }: EvidenceProps & { id: string }) {
  const { t } = useAvatarLanguage();
  const panel = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    panel.current?.focus({ preventScroll: true });
  }, []);
  return (
    <section
      className="avatar-reading-evidence"
      id={id}
      ref={panel}
      tabIndex={-1}
      aria-label={t('判断依据', 'Evidence')}
    >
      <Excerpts {...props} />
    </section>
  );
}

function Excerpts({ reading, onSelectEntry }: EvidenceProps) {
  const { language, t } = useAvatarLanguage();
  const [limit, setLimit] = useState(5);
  if (!reading?.sources.length)
    return <p role="status">{t('当前没有可用的依据。', 'No evidence is available right now.')}</p>;
  return (
    <>
      <p>{reading.explanation}</p>
      <ul>
        {reading.sources.slice(0, limit).map((source) => {
          const date = source.occurred ?? source.recorded;
          const excerpt = (
            <span>
              {Number.isFinite(date) && (
                <time>
                  {source.occurred == null && t('记录于 ', 'Recorded ')}
                  {new Date(date).toLocaleDateString(language === 'en' ? 'en-US' : 'zh-CN')}
                </time>
              )}
              {source.text}
            </span>
          );
          return (
            <li key={source.id}>
              {source.entryId && onSelectEntry ? (
                <button type="button" onClick={() => onSelectEntry(source.entryId)}>
                  {excerpt}
                  <ChevronRight size={16} strokeWidth={1.5} aria-hidden="true" />
                </button>
              ) : (
                excerpt
              )}
            </li>
          );
        })}
      </ul>
      {reading.sources.length > limit && (
        <button type="button" onClick={() => setLimit((n) => n + 5)}>
          {t('查看更多依据', 'Show more evidence')}
        </button>
      )}
    </>
  );
}
