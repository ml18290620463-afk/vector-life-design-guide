import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Binary, ChevronDown, ChevronRight } from 'lucide-react';
import type { DiaryEntry } from '../types';
import type { TranslationDictionary } from '../i18n/translations';
import { ArchiveEntryCard } from './ArchiveEntryCard';
import type { ArchiveGroupingMode } from '../hooks/useArchiveGrouping';

interface ArchiveVaultEntriesProps {
  t: TranslationDictionary;
  groupingMode: ArchiveGroupingMode;
  groupKeys: string[];
  groupedEntries: Record<string, DiaryEntry[]>;
  /** Snapshot of the live "now" tick used by the cards' time-lock logic. */
  now: number;
  onSelectEntry: (entry: DiaryEntry) => void;
}

const LIST_VIEW_THRESHOLD = 10;

/**
 * The vault tab of ArchiveVault: empty state when there's nothing to
 * show, otherwise a list of expandable group panels (year/month/day)
 * each containing either a list-view or grid-view rendering of the
 * `ArchiveEntryCard` children.
 *
 * Pulled out of `ArchiveVault.tsx` as part of Phase 2 §2.k.
 */
export const ArchiveVaultEntries: React.FC<ArchiveVaultEntriesProps> = ({
  t,
  groupingMode,
  groupKeys,
  groupedEntries,
  now,
  onSelectEntry,
}) => {
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

  const toggleGroup = (key: string) =>
    setExpandedGroups((prev) => ({ ...prev, [key]: !(prev[key] ?? true) }));

  if (groupKeys.length === 0) {
    return (
      <div
        className="flex flex-col items-center justify-center py-20 rounded-xl bg-white/70"
      >
        <Binary
          className="w-16 h-16 mb-4 text-vector-slate-soft/20"
        />
        <p className="text-lg text-vector-slate-soft">
          {t.archiveEmpty}
        </p>
        <p
          className="text-sm text-vector-slate-soft/60"
        >
          {t.waitingForData}
        </p>
      </div>
    );
  }

  return (
    <div className="archive-past-timeline space-y-8">
      {groupKeys.map((key) => {
        const bucket = groupedEntries[key];
        const isExpanded = expandedGroups[key] ?? true;
        const isListView = bucket.length > LIST_VIEW_THRESHOLD;

        return (
          <div key={key} className="archive-past-group relative">
            {/* Header Line */}
            <div
              className="absolute left-[19px] top-10 bottom-0 w-[2px] z-0 bg-slate-100"
            />

            <button
              type="button"
              onClick={() => toggleGroup(key)}
              aria-expanded={isExpanded}
              className="archive-past-group-toggle relative z-10 flex items-center gap-4 w-full text-left group mb-4"
            >
              <div
                className={`w-10 h-10 flex items-center justify-center border transition-all duration-300 ${isExpanded ? ('bg-vector-cyan-brand/5 border-vector-cyan-brand text-vector-cyan-brand') : 'bg-white border-vector-cyan-brand/10 text-vector-slate-soft/40 group-hover:border-vector-cyan-brand'}`}
              >
                {isExpanded ? (
                  <ChevronDown className="w-5 h-5" />
                ) : (
                  <ChevronRight className="w-5 h-5" />
                )}
              </div>
              <div className="flex-1 pb-2 transition-colors flex items-end justify-between">
                <div className="flex flex-col">
                  <span
                    className="text-[10px] font-mono opacity-40 uppercase tracking-widest text-slate-500"
                  >
                    {groupingMode === 'year' ? t.year : groupingMode === 'month' ? t.month : t.day}
                  </span>
                  <span
                    className="text-4xl font-bold transition-colors text-vector-ink-strong/80 group-hover:text-vector-cyan-brand"
                  >
                    {key}
                  </span>
                </div>
                <span
                  className="text-xs font-mono mb-1 text-vector-slate-soft"
                >
                  {bucket.length} {t.dataSamples}
                </span>
              </div>
            </button>

            <AnimatePresence initial={false}>
              {isExpanded && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.5, ease: 'easeInOut' }}
                  className="archive-past-group-body overflow-hidden pl-14"
                >
                  <div
                    className={
                      isListView
                        ? 'space-y-4 pb-4'
                        : 'min-h-0 grid grid-cols-1 md:grid-cols-2 gap-4 pb-4'
                    }
                  >
                    {bucket.map((entry, idx) => (
                      <ArchiveEntryCard
                        key={entry.id}
                        t={t}
                        entry={entry}
                        index={idx + 1}
                        isListView={isListView}
                        delayIndex={idx}
                        now={now}
                        onSelect={onSelectEntry}
                      />
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
};
