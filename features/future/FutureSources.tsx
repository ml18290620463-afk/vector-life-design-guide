import { useState } from 'react';
import { PrincipleBody } from '../past/PrincipleBody';
import { FutureModal } from './FutureNavigation';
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
  const [reading, setReading] = useState(false);
  const c = futureCopy[language];

  const principle = principles?.find((p) => p.id === d.sourcePrincipleId);
  const sourceIds = new Set([
    ...(d.sourceEntryIds ?? []),
    ...(principle?.derivedFromEntryIds ?? []),
  ]);
  const originals = entries.filter(
    (entry) =>
      !entry.isLocked &&
      !entry.isEncrypted &&
      sourceIds.has(entry.id) &&
      !(entry.unlockAt && entry.unlockAt > Date.now()),
  );
  if (!principle && !originals.length) return null;
  return (
    <div className="future-source">
      {principle && (
        <>
          <button
            type="button"
            disabled={busy}
            aria-haspopup="dialog"
            onClick={() => setReading(true)}
          >
            {c.sourcePrinciple} · {principle.text}
          </button>
          {reading && (
            <FutureModal
              open
              className="past-action-dialog"
              title={c.sourcePrinciple}
              onClose={() => setReading(false)}
            >
              <PrincipleBody principle={principle} entries={entries} language={language} />
              <div className="past-action-dialog__actions">
                <button data-cancel onClick={() => setReading(false)}>
                  {c.close}
                </button>
              </div>
            </FutureModal>
          )}
        </>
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
