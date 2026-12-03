import { useState } from 'react';
import type { Direction, FutureEvent } from '../../types/futureDirection';
import { futureCopy } from './futureCopy';
import { eventSummary, eventDate, newestEvents } from './futureEventCopy';
export function ProgressCard({
  direction: d,
  events,
  language,
  busy,
  open,
  complete,
  dismiss,
  save,
}: {
  direction: Direction;
  events: FutureEvent[];
  language: 'zh' | 'en';
  busy: boolean;
  open: () => void;
  complete: () => Promise<boolean>;
  dismiss: () => void;
  save: (kind: 'step' | 'advance' | 'obstacle', text: string) => Promise<boolean>;
}) {
  const c = futureCopy[language];
  const [kind, setKind] = useState<'step' | 'advance' | 'obstacle' | null>(null);
  const [text, setText] = useState('');
  const latest = newestEvents(events)[0];
  const start = (next: typeof kind) => {
    setText(next === 'step' ? (d.currentStep?.text ?? '') : '');
    setKind(next);
  };
  return (
    <article className="future-progress-card" aria-label={`${c.progress}：${d.title}`}>
      <button className="future-progress-owner" onClick={open}>
        {d.title}
      </button>
      <div className="future-progress-action">
        <strong>{d.currentStep?.text}</strong>
        <button
          disabled={busy || !d.currentStep}
          aria-label={c.complete}
          onClick={() =>
            void complete().then((ok) => {
              if (ok) {
                setText('');
                setKind('step');
              }
            })
          }
        >
          ✓
        </button>
        <button disabled={busy} aria-label={c.adjust} onClick={() => start('step')}>
          ↻
        </button>
      </div>
      <div className="future-progress-latest">
        <button className="future-latest-summary" onClick={open}>
          {latest
            ? `${c.recent}：${eventDate(latest)} ${eventSummary(latest, language)}`
            : c.history}
        </button>
        <div className="future-quick-actions">
          <button disabled={busy} onClick={() => start('advance')}>
            {c.addAdvance}
          </button>
          <button disabled={busy} onClick={() => start('obstacle')}>
            {c.addObstacle}
          </button>
        </div>
      </div>
      {kind && (
        <form
          className="future-inline-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (text.trim())
              void save(kind, text.trim()).then((ok) => {
                if (ok) {
                  setKind(null);
                  dismiss();
                }
              });
          }}
        >
          <input
            autoFocus
            required
            aria-label={c[kind]}
            value={text}
            disabled={busy}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.stopPropagation();
                setKind(null);
                dismiss();
              }
              if (event.key === 'Enter' && event.nativeEvent.isComposing) event.preventDefault();
            }}
          />
        </form>
      )}
    </article>
  );
}
