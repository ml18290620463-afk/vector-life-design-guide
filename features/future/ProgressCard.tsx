import type { Progress } from '../../types/futureDirection';
import { lastActivity } from '../../services/futureProgress';
import { localDate } from '../../services/futureDomain';
import { useId } from 'react';

export function ProgressCard({
  item,
  open,
  draftLabel,
}: {
  draftLabel?: string;
  item: Progress;
  open: () => void;
}) {
  const description = useId();
  const date = localDate(new Date(item.endedAt ?? lastActivity(item)));
  return (
    <article aria-label={item.title}>
      <button
        data-focus={item.id}
        className="future-row future-progress-action"
        onClick={open}
        aria-label={item.title}
        aria-describedby={
          [draftLabel && description + '-draft', item.notes.length && description]
            .filter(Boolean)
            .join(' ') || undefined
        }
      >
        <strong>{item.title}</strong>
        <div className="future-activity">
          <time dateTime={date}>{date.replaceAll('-', '.')}</time>
          {draftLabel && <span id={description + '-draft'}>{draftLabel}</span>}
        </div>
        {item.notes.length > 0 && (
          <span id={description} className="future-excerpt">
            {item.notes[0].content}
          </span>
        )}
      </button>
    </article>
  );
}
