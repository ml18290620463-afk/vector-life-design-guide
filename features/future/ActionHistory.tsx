import type { Direction, FutureEvent, Progress } from '../../types/futureDirection';
import { eventDate } from './futureEventCopy';
import { futureCopy } from './futureCopy';
import { ProgressCard } from './ProgressCard';

export function ActionHistory({
  history,
  earlier,
  directions,
  language,
  open,
}: {
  history: Progress[];
  earlier: Map<string, FutureEvent[]>;
  directions: Direction[];
  language: 'zh' | 'en';
  open: (event: Progress) => void;
}) {
  const c = futureCopy[language];
  return (
    <section className="future-list" aria-label={c.historyTitle}>
      {history.map((event) => (
        <ProgressCard key={event.id} item={event} open={() => open(event)} />
      ))}
      {directions.map((d) => {
        const updates = earlier.get(d.id);
        if (!updates) return null;
        return (
          <details className="future-earlier" key={d.id}>
            <summary>
              {c.earlier} · {d.title}
            </summary>
            <ol className="future-trail">
              {updates.map((note) => (
                <li key={note.id}>
                  <time dateTime={new Date(note.createdAt).toISOString()}>{eventDate(note)}</time>
                  <p>{note.content}</p>
                </li>
              ))}
            </ol>
          </details>
        );
      })}
      {!history.length && !earlier.size && <p className="future-empty-archive">{c.emptyHistory}</p>}
    </section>
  );
}
