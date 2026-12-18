import type { DiaryEntry, Principle } from '../../types';
import type { Direction } from '../../types/futureDirection';
import { futureCopy } from './futureCopy';
export function FutureSources({
  target: d,
  entries,
  principles,
  language,
  busy,
  select,
}: {
  target: Pick<Direction, 'sourcePrincipleId' | 'sourceEntryIds'>;
  entries: DiaryEntry[];
  principles?: Principle[];
  language: 'zh' | 'en';
  busy: boolean;
  select: (entry: DiaryEntry) => void;
}) {
  const c = futureCopy[language];

  const principle = principles?.find((p) => p.id === d.sourcePrincipleId);
  const originals = entries.filter(
    (entry) =>
      !entry.isLocked &&
      d.sourceEntryIds?.includes(entry.id) &&
      !(entry.unlockAt && entry.unlockAt > Date.now()),
  );
  if (!principle && !originals.length) return null;
  return (
    <div className="future-source">
      {principle && (
        <span>
          {c.sourcePrinciple} · {principle.text}
        </span>
      )}
      {originals.map((entry) => (
        <button
          disabled={busy}
          key={entry.id}
          onClick={() => {
            select(entry);
          }}
        >
          {c.original} · {new Date(entry.createdAt).toLocaleDateString(language)}
        </button>
      ))}
    </div>
  );
}
