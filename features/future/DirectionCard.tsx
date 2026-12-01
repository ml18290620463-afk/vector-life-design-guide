import type { Direction, DirectionStatus, FutureEvent } from '../../types/futureDirection';
import type { PracticeReflectionContext } from '../../types/future';
import { computeStagnationDays } from '../../services/futureDirectionDomain';
import { localDate } from '../../services/futureDomain';
import { futureCopy } from './futureCopy';

export function DirectionCard({
  direction: d,
  events,
  language,
  busy,
  open,
  complete,
  changeStatus,
  onReflectInPast,
}: {
  direction: Direction;
  events: FutureEvent[];
  language: 'zh' | 'en';
  busy: boolean;
  open: (kind: 'direction' | 'step' | 'advance' | 'obstacle') => void;
  complete: () => void;
  changeStatus: (status: DirectionStatus) => void;
  onReflectInPast?: (context: PracticeReflectionContext) => void;
}) {
  const c = futureCopy[language];
  const days = computeStagnationDays(d, Date.now());
  const sorted = [...events].sort((a, b) => b.createdAt - a.createdAt);
  const reflect = () =>
    onReflectInPast?.({
      actionId: d.id,
      practiceRecordId: sorted[0]?.id ?? d.id,
      actionTitle: d.title,
      result: sorted[0]?.content ?? d.why ?? d.title,
      occurredOn: localDate(),
      nextStep: d.status === 'abandoned' ? 'end' : d.status === 'paused' ? 'pause' : 'continue',
    });
  const describe = (e: FutureEvent) => (e.nextStatus ? c[e.nextStatus] : e.content);
  return (
    <article className="future-direction" aria-label={d.title}>
      <header>
        <h2>{d.title}</h2>
        <button disabled={busy} onClick={() => open('direction')}>
          {c.edit}
        </button>
      </header>
      {d.why && <p className="future-why">{d.why}</p>}
      <div className="future-meta">
        <label>
          {c.status}
          <select
            disabled={busy}
            value={d.status}
            onChange={(e) => changeStatus(e.target.value as DirectionStatus)}
          >
            {(['active', 'paused', 'completed', 'abandoned'] as const).map((s) => (
              <option value={s} key={s}>
                {c[s]}
              </option>
            ))}
          </select>
        </label>
        <span>{d.aiVisibility === 'private' ? c.private : c.allowed}</span>
      </div>
      <div className="future-next">
        <span className="future-muted">{c.next}</span>
        <p>{d.currentStep?.text ?? c.noStep}</p>
        {d.status === 'active' && days > 0 && (
          <small>{c.stalled.replace('{days}', String(days))}</small>
        )}
        {d.status === 'active' && (
          <div className="future-actions">
            {d.currentStep && (
              <button disabled={busy} onClick={complete}>
                {c.complete}
              </button>
            )}
            <button disabled={busy} onClick={() => open('step')}>
              {d.currentStep ? c.adjust : c.addStep}
            </button>
          </div>
        )}
      </div>
      {sorted.length > 0 && (
        <details className="future-timeline">
          <summary>
            {c.recent}：{describe(sorted[0])}
          </summary>
          <ol>
            {sorted.map((e) => (
              <li key={e.id}>
                <time>
                  {new Date(e.createdAt).toLocaleDateString(language === 'zh' ? 'zh-CN' : 'en-US')}
                </time>
                <span>
                  {c[e.kind]}：{describe(e)}
                </span>
              </li>
            ))}
          </ol>
          {onReflectInPast && <button onClick={reflect}>{c.reflect}</button>}
        </details>
      )}
      {d.status !== 'active' && !sorted.length && onReflectInPast && (
        <button onClick={reflect}>{c.reflect}</button>
      )}
      {d.status === 'active' && (
        <footer>
          <button disabled={busy} onClick={() => open('advance')}>
            {c.addAdvance}
          </button>
          <button disabled={busy} onClick={() => open('obstacle')}>
            {c.addObstacle}
          </button>
        </footer>
      )}
    </article>
  );
}
