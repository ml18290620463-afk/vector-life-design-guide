import React from 'react';
import { motion } from 'motion/react';
import { Lock, Paperclip, Shield } from 'lucide-react';
import type { DiaryEntry } from '../types';
import type { TranslationDictionary } from '../i18n/translations';
import { buildArchiveId } from '../lib/archiveId';
import { formatDateDots } from '../lib/dateFormat';
import { PastEntryPreview } from './PastEntryPreview';

interface ArchiveEntryCardProps {
  t: TranslationDictionary;
  entry: DiaryEntry;
  /** 1-based ordinal inside its bucket; rendered as the spine badge in
   *  list view. */
  index: number;
  /** True when the parent group has > 10 entries (renders as a flat
   *  list row instead of a grid card). */
  isListView: boolean;
  /** Animation index used for the staggered entry transition. */
  delayIndex: number;
  /** Snapshot of the live "now" timestamp; entries with `unlockAt > now`
   *  render as time-locked. */
  now: number;
  /** Click handler — the parent decides whether to navigate or no-op
   *  on time-locked entries (we still call this so the parent can
   *  surface a toast etc.; the card visually disables itself). */
  onSelect: (entry: DiaryEntry) => void;
}

/**
 * Single entry inside an ArchiveVault year/month/day bucket. Renders
 * either as a flat list row (when the bucket has > 10 entries) or as a
 * grid card. Time-locked entries get a desaturated style + lock badge
 * and the click handler visually disables itself.
 *
 * Pulled out of `ArchiveVault.tsx` as part of Phase 2 §2.k.
 */
export const ArchiveEntryCard: React.FC<ArchiveEntryCardProps> = ({
  t,
  entry,
  index,
  isListView,
  delayIndex,
  now,
  onSelect,
}) => {
  const isTimeLocked = !!(entry.unlockAt && entry.unlockAt > now);
  const archiveId = buildArchiveId(entry);
  const displayIdx = index < 10 ? `0${index}` : `${index}`;

  const handleClick = () => {
    if (isTimeLocked) return;
    onSelect(entry);
  };

  if (isListView) {
    return (
      <motion.div
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: delayIndex * 0.03 }}
        onClick={handleClick}
        className="archive-past-entry archive-past-entry--list flex items-stretch group/container"
      >
        {/* Structural Spine Segment */}
        <div className="relative w-12 flex items-center justify-center pointer-events-none">
          <div className="absolute left-1/2 top-0 bottom-0 w-px border-l border-dashed transform -translate-x-1/2 border-slate-200" />
          <div className="z-10 text-[7px] font-black font-mono px-1.5 py-0.5 rounded border shadow-sm transition-all duration-300 group-hover/container:scale-110 bg-white border-slate-300 text-slate-400">
            {displayIdx}
          </div>
        </div>

        <div
          className={`flex-1 p-4 border transition-all cursor-pointer group/item relative overflow-hidden text-[13px] rounded-lg ${
            isTimeLocked
              ? 'border-indigo-200 bg-indigo-50/50 cursor-not-allowed opacity-80 shadow-sm'
              : 'bg-gradient-to-r from-white/90 to-white/60 border-vector-cyan-brand/10 hover:bg-white hover:border-vector-cyan-brand text-vector-slate-mid shadow-paper-card'
          }`}
        >
          {/* Outer Frame Accent for List Item */}
          <div className="absolute top-0 left-0 w-full h-[1px] opacity-10 bg-vector-cyan-brand" />
          <div className="absolute bottom-0 left-0 w-full h-[1px] opacity-10 bg-vector-cyan-brand" />

          <div className="absolute inset-0 opacity-0 group-hover/item:opacity-100 transition-opacity duration-500 pointer-events-none bg-gradient-to-r from-cyan-500/5 to-transparent" />

          {/* Scanning Laser Line (List View) */}
          <motion.div
            className="absolute top-0 bottom-0 w-1 pointer-events-none z-10 opacity-0 group-hover/item:opacity-100 bg-gradient-to-b from-transparent via-cyan-400 to-transparent"
            initial={{ left: '-5%' }}
            whileHover={{
              left: ['-5%', '105%'],
              transition: { duration: 1.5, repeat: Infinity, ease: 'linear' },
            }}
          />

          {/* Stereoscopic Decorative Brackets */}
          <div className="absolute top-0 right-0 w-2 h-2 border-t border-r opacity-0 group-hover/item:opacity-60 transition-all duration-300 border-cyan-600" />
          <div className="absolute bottom-1 left-0 w-0.5 h-4 opacity-30 bg-cyan-200" />

          <div className="relative z-10 flex flex-col gap-3">
            <PastEntryPreview
              entry={entry}
              variant="archive-list"
              archiveId={archiveId}
              isTimeLocked={isTimeLocked}
              t={t}
              sampleBadge={
                entry.isSample ? (
                  <span
                    data-testid="archive-sample-badge"
                    title={t.sampleBadgeAria ?? 'Sample reflection'}
                    className="shrink-0 text-[7px] font-mono uppercase tracking-[0.3em] px-1.5 py-0.5 border rounded-sm border-amber-300 text-amber-700 bg-amber-50/80"
                  >
                    {t.sampleBadge ?? 'Sample'}
                  </span>
                ) : undefined
              }
            />
          </div>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ delay: delayIndex * 0.05 }}
      onClick={handleClick}
      className={`archive-past-entry archive-past-entry--grid border p-4 transition-all cursor-pointer group/item relative overflow-hidden rounded-sm ${
        isTimeLocked
          ? 'bg-indigo-50/60 border-indigo-200/40 cursor-not-allowed grayscale opacity-70 shadow-inset-glow-rose-soft'
          : 'bg-gradient-to-br from-white to-slate-50 border-vector-cyan-brand/10 hover:border-vector-cyan-brand hover:shadow-lg'
      }`}
    >
      {/* Nested Mechanical Frame (Grid) */}
      <div className="absolute inset-[2px] border pointer-events-none transition-all duration-500 opacity-20 border-slate-200 group-hover/item:border-cyan-200" />

      {/* Inner Depth Glow (Grid) */}
      <div className="absolute inset-0 opacity-0 group-hover/item:opacity-100 transition-opacity duration-700 pointer-events-none shadow-inset-glow-vector-cyan-brand" />

      {/* Scanning Laser Line (Grid View) */}
      <motion.div
        className="absolute left-0 right-0 h-0.5 pointer-events-none z-10 opacity-0 group-hover/item:opacity-100 bg-gradient-to-r from-transparent via-cyan-400 to-transparent"
        initial={{ top: '-5%' }}
        whileHover={{
          top: ['-5%', '105%'],
          transition: { duration: 2, repeat: Infinity, ease: 'linear' },
        }}
      />

      {/* Stereoscopic Decorative Brackets for Grid Item */}
      <div className="absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 transition-all duration-300 border-slate-100 group-hover/item:border-cyan-600" />
      <div className="absolute bottom-0 right-0 w-3 h-3 border-b border-r transition-all duration-300 border-slate-100 group-hover/item:border-cyan-200" />

      {entry.isSample && (
        <span
          data-testid="archive-sample-badge-grid"
          title={t.sampleBadgeAria ?? 'Sample reflection'}
          className="absolute top-2 right-2 z-20 text-[7px] font-mono uppercase tracking-[0.3em] px-1.5 py-0.5 border rounded-sm border-amber-300 text-amber-700 bg-amber-50/80"
        >
          {t.sampleBadge ?? 'Sample'}
        </span>
      )}

      <div className="absolute top-0 right-10 text-[8px] font-mono opacity-20 group-hover/item:opacity-40 transition-opacity p-1 border-x border-b tracking-tighter text-slate-500 border-slate-200">
        {archiveId}
      </div>

      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-2">
          <div
            className={`p-1.5 rounded transition-colors ${isTimeLocked ? 'bg-vector-magenta/10 text-vector-magenta shadow-glow-vector-magenta-soft' : 'bg-cyan-500/5 text-cyan-600'}`}
          >
            {isTimeLocked ? <Lock className="w-3.5 h-3.5" /> : <Shield className="w-3.5 h-3.5" />}
          </div>
          {entry.attachment && entry.attachment.type !== 'image' && (
            <Paperclip className="w-3 h-3 text-cyan-500" />
          )}
        </div>
        <span className="text-[10px] border px-1.5 py-0.5 rounded-sm font-mono tracking-tighter text-vector-slate-soft border-vector-cyan-brand/10">
          {formatDateDots(entry.createdAt)}
        </span>
      </div>
      <PastEntryPreview entry={entry} variant="archive-grid" />
      <div className="flex items-center justify-end border-t border-dashed mt-4 pt-2 border-vector-cyan-brand/5">
        <span
          className={`text-[8px] font-black uppercase tracking-tighter sm:opacity-0 group-hover/item:opacity-100 transition-opacity ${isTimeLocked ? 'text-vector-magenta neon-glow-alert' : 'text-teal-500'}`}
        >
          {isTimeLocked ? 'RES_LOCK' : 'CLR_AUTH'}
        </span>
      </div>
    </motion.div>
  );
};
