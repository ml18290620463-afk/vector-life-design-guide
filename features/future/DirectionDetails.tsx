import type { ReactNode } from 'react';
import { ChevronRight, Link2, Pencil, Trash2 } from 'lucide-react';
import { localDate } from '../../services/futureDomain';
import type { Progress, Direction } from '../../types/futureDirection';

import { VisibilityButton } from './FutureVisibility';
import { futureCopy } from './futureCopy';

export function DirectionDetails({
  direction: d,
  items,
  linkProgress,
  show,
  visibility,
  sources,
  busy = false,
  language,
}: {
  direction: Direction;
  items: Progress[];
  linkProgress: () => void;
  show: (id: string) => void;
  visibility: () => void;
  sources: ReactNode;
  busy?: boolean;
  language: 'zh' | 'en';
}) {
  const c = futureCopy[language];
  const date = localDate(new Date(d.createdAt));
  return (
    <div className="future-focus">
      <h2 id="future-detail-title">{d.title}</h2>
      <div className="future-meta">
        <span className="future-status" data-status={d.status}>
          {c[d.status]}
        </span>
        <time dateTime={date}>{date.replaceAll('-', '.')}</time>
        <VisibilityButton target={d} language={language} busy={busy} open={visibility} />
      </div>
      {d.why && <p className="future-intention">{d.why}</p>}
      {sources}
      <section className="future-related" aria-label={c.related}>
        <button
          className="future-link-action"
          data-focus="links"
          aria-haspopup="dialog"
          disabled={busy}
          onClick={linkProgress}
        >
          <Link2 size={16} aria-hidden="true" />
          {c.linkProgress}
        </button>
        {items.map((p) => (
          <button
            className="future-owner"
            key={p.id}
            data-focus={p.id}
            disabled={busy}
            onClick={() => show(p.id)}
          >
            <span>{p.title}</span>
            {p.endedAt !== undefined && <span className="future-status">{c.ended}</span>}
            <ChevronRight size={14} aria-hidden="true" />
          </button>
        ))}
      </section>
    </div>
  );
}

export function DirectionOptions({
  language,

  busy,
  edit,
  remove,
}: {
  language: 'zh' | 'en';

  busy: boolean;
  edit: () => void;
  remove: () => void;
}) {
  const c = futureCopy[language];
  return (
    <>
      <button disabled={busy} aria-haspopup="dialog" onClick={edit}>
        <Pencil size={16} aria-hidden="true" />
        {c.edit}
      </button>

      <button className="future-danger" disabled={busy} aria-haspopup="dialog" onClick={remove}>
        <Trash2 size={16} aria-hidden="true" />
        {c.removeDirection}
      </button>
    </>
  );
}
