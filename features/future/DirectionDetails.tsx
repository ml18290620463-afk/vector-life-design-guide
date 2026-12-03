import { useState } from 'react';
import { SilkModal } from '../../components/silk/SilkModal';
import type { Direction, FutureEvent } from '../../types/futureDirection';
import type { PracticeReflectionContext } from '../../types/future';
import { localDate } from '../../services/futureDomain';
import { futureCopy } from './futureCopy';
import { describeEvent, eventDate, newestEvents } from './futureEventCopy';
export function DirectionDetails({
  direction: d,
  events,
  language,
  busy,
  notice,
  save,
  close,
  onReflectInPast,
}: {
  direction: Direction;
  events: FutureEvent[];
  language: 'zh' | 'en';
  busy: boolean;
  notice: string;
  save: (text: string) => Promise<boolean>;
  close: () => void;
  onReflectInPast?: (context: PracticeReflectionContext) => void;
}) {
  const c = futureCopy[language];
  const [text, setText] = useState(d.currentStep?.text ?? '');
  const sorted = newestEvents(events);
  return (
    <SilkModal open title={d.title} onClose={close} className="future-editor-modal">
      <div className="future-editor-form future-details">
        {d.status === 'active' && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (text.trim()) void save(text.trim());
            }}
          >
            <label>
              {c.next}
              <input
                required
                value={text}
                disabled={busy}
                onChange={(event) => setText(event.target.value)}
              />
            </label>
            <button disabled={busy || !text.trim()}>{c.saveAction}</button>
          </form>
        )}
        {d.why && (
          <p>
            {c.why}：{d.why}
          </p>
        )}
        {d.status !== 'active' && <p>{c[d.status]}</p>}
        {notice && <p role="alert">{notice}</p>}
        <h3>{c.history}</h3>
        <ol className="future-history">
          {sorted.map((event) => (
            <li key={event.id}>
              <time dateTime={new Date(event.createdAt).toISOString()}>{eventDate(event)}</time>
              <span>
                {c[event.kind]} · {describeEvent(event, language)}
              </span>
            </li>
          ))}
        </ol>
        {onReflectInPast && (
          <button
            disabled={busy}
            onClick={() => {
              onReflectInPast({
                actionId: d.id,
                practiceRecordId: sorted[0]?.id ?? d.id,
                actionTitle: d.title,
                result: sorted[0]?.content ?? d.why ?? d.title,
                occurredOn: localDate(),
                nextStep:
                  d.status === 'abandoned' ? 'end' : d.status === 'paused' ? 'pause' : 'continue',
              });
              close();
            }}
          >
            {c.reflect}
          </button>
        )}
        <button disabled={busy} onClick={close}>
          {c.close}
        </button>
      </div>
    </SilkModal>
  );
}
