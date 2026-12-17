import { useId } from 'react';
import { ListFilter } from 'lucide-react';
import type { Direction, DirectionStatus } from '../../types/futureDirection';
import { localDate } from '../../services/futureDomain';
import { futureCopy } from './futureCopy';

const statuses: DirectionStatus[] = ['active', 'paused', 'completed', 'abandoned'];
export type DirectionFilter = DirectionStatus | 'all';
type Language = 'zh' | 'en';

function StatusOptions({ language }: { language: Language }) {
  return statuses.map((status) => (
    <option key={status} value={status}>
      {futureCopy[language][status]}
    </option>
  ));
}

export function DirectionFilterControl({
  language,
  value,
  onChange,
}: {
  language: Language;
  value: DirectionFilter;
  onChange: (value: DirectionFilter) => void;
}) {
  const c = futureCopy[language];
  return (
    <label className="future-picker future-filter" title={c.filter}>
      <ListFilter size={20} aria-hidden="true" />
      {value !== 'all' && <span aria-hidden="true">{c[value]}</span>}
      <select
        aria-label={c.filter}
        value={value}
        onChange={(event) => onChange(event.target.value as DirectionFilter)}
      >
        <option value="all">{c.all}</option>
        <StatusOptions language={language} />
      </select>
    </label>
  );
}

type DirectionActions = {
  language: Language;
  busy: boolean;
  changeStatus: (id: string, status: DirectionStatus) => void;
};

export function DirectionList({
  directions,
  language,
  open,
  filter,
  clearFilter,
  ...actions
}: DirectionActions & {
  directions: Direction[];
  open: (id: string) => void;
  filter: DirectionFilter;
  clearFilter: () => void;
}) {
  const c = futureCopy[language];
  const items = directions
    .filter((d) => filter === 'all' || d.status === filter)
    .sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id));
  return (
    <section className="future-list future-directions" aria-label={c.title}>
      {items.map((d) => (
        <DirectionCard
          key={d.id}
          direction={d}
          language={language}
          open={() => open(d.id)}
          {...actions}
        />
      ))}
      {!items.length && directions.length > 0 && (
        <div className="future-empty-archive">
          <p role="status">{c.noMatches}</p>
          <button onClick={clearFilter}>{c.showAll}</button>
        </div>
      )}
    </section>
  );
}

export function DirectionCard({
  direction: d,
  open,
  language,
  busy,
  changeStatus,
}: DirectionActions & { direction: Direction; open: () => void }) {
  const dateId = useId();
  const date = localDate(new Date(d.createdAt));
  return (
    <article className="future-direction" aria-label={d.title}>
      <button
        data-focus={d.id}
        className="future-row future-direction-title"
        aria-label={d.title}
        aria-describedby={dateId}
        onClick={open}
      >
        <span>{d.title}</span>
        <time id={dateId} dateTime={date}>
          {date.replaceAll('-', '.')}
        </time>
      </button>
      <DirectionStatusPicker
        direction={d}
        language={language}
        busy={busy}
        changeStatus={changeStatus}
      />
    </article>
  );
}

export function DirectionStatusPicker({
  direction: d,
  language,
  busy,
  changeStatus,
}: DirectionActions & { direction: Direction }) {
  const c = futureCopy[language];
  return (
    <label className="future-picker" title={c.status}>
      <span className="future-status" data-status={d.status} aria-hidden="true">
        {c[d.status]}
      </span>
      <select
        aria-label={d.title + ' · ' + c.status}
        value={d.status}
        aria-disabled={busy}
        onChange={(event) => {
          const status = event.target.value as DirectionStatus;
          if (!busy && status !== d.status) changeStatus(d.id, status);
        }}
      >
        <StatusOptions language={language} />
      </select>
    </label>
  );
}
