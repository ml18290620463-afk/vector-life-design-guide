import { useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { formatEntryDateTime } from '../lib/dateFormat';
import { splitEntryContent } from '../lib/entryContent';
import type { DiaryEntry, Language } from '../types';
import { PastEntryTags } from './PastEntryText';

export function PastEntryExcerpt({
  entry,
  language,
  restored,
}: {
  entry: DiaryEntry;
  language: Language;
  restored: boolean;
}) {
  const zh = language === 'zh';
  const copy = (chinese: string, english: string) => (zh ? chinese : english);
  const [expanded, setExpanded] = useState(false);
  const [truncated, setTruncated] = useState(false);
  const excerpt = useRef<HTMLParagraphElement>(null);
  const { body } = splitEntryContent(entry.content);
  const mediaType = entry.nowMaterials?.[0]?.type ?? entry.attachment?.type;
  const media = { video: zh ? '视频记录' : 'Video entry', image: zh ? '图片记录' : 'Photo entry' };
  const fallback = copy('素材记录', 'Media entry');
  const mediaLabel = mediaType === 'image' || mediaType === 'video' ? media[mediaType] : fallback;

  useLayoutEffect(() => {
    const text = excerpt.current;
    if (expanded || !text) return;
    const measure = () => setTruncated(text.scrollHeight > text.clientHeight + 1);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(text);
    return () => observer.disconnect();
  }, [expanded, body]);

  return (
    <div className="past-entry-editor__source" data-expanded={expanded}>
      <time dateTime={new Date(entry.createdAt).toISOString()}>
        {formatEntryDateTime(entry.createdAt, language)}
        {restored && (
          <span role="status" className="past-entry-editor__restored">
            {zh ? '已恢复草稿' : 'Draft restored'}
          </span>
        )}
      </time>
      <div
        className="past-entry-editor__excerpt"
        role={expanded ? 'region' : undefined}
        aria-label={expanded ? (zh ? '原记录' : 'Original entry') : undefined}
        tabIndex={expanded ? 0 : undefined}
      >
        <p ref={excerpt}>{body || mediaLabel}</p>
        {expanded && <PastEntryTags entry={entry} />}
      </div>
      {(truncated || expanded || entry.tags.length > 0) && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-label={
            expanded
              ? copy('收起原记录', 'Collapse original entry')
              : copy('展开原记录', 'Expand original entry')
          }
          onClick={() => setExpanded(!expanded)}
        >
          <ChevronDown size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
