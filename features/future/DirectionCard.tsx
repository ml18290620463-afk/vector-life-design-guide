import type { Direction, DirectionStatus } from '../../types/futureDirection';
import { futureCopy } from './futureCopy';

export function DirectionCard({
  direction: d,
  language,
  busy,
  open,
  edit,
  changeStatus,
  remove,
}: {
  direction: Direction;
  language: 'zh' | 'en';
  busy: boolean;
  open: () => void;
  edit: () => void;
  remove: () => void;
  changeStatus: (status: DirectionStatus) => void;
}) {
  const c = futureCopy[language];
  return (
    <article className="future-direction" aria-label={d.title}>
      <button className="future-direction-title" onClick={open}>
        {d.title}
      </button>
      <details className="future-menu">
        <summary aria-label={`${c.menu}：${d.title}`}>···</summary>
        <div className="future-menu-items">
          {d.status === 'active' && (
            <button disabled={busy} onClick={open}>
              {c.addStep}
            </button>
          )}
          <button disabled={busy} onClick={edit}>
            {c.edit}
          </button>
          {(d.status === 'active'
            ? (['paused', 'completed', 'abandoned'] as const)
            : (['active'] as const)
          ).map((status) => (
            <button key={status} disabled={busy} onClick={() => changeStatus(status)}>
              {status === 'active' ? c.restore : c[status]}
            </button>
          ))}
          <button disabled={busy} onClick={remove}>
            {c.remove}
          </button>
        </div>
      </details>
    </article>
  );
}
