import '../../styles/lazy/past.css';
import { usePastRecordProcessing } from '../mobile/usePastRecordProcessing';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ListChecks, Trash2 } from 'lucide-react';
import { TRANSLATIONS } from '../../constants';
import type {
  DiaryEntry,
  Language,
  PatternPrincipleLink,
  PatternPrincipleLinkStatus,
  PatternPrincipleRelation,
  Principle,
} from '../../types';
import { PastActionDialog } from '../../components/PastActionDialog';
import { SilkButton } from '../../components/silk/SilkButton';
import { SilkSegmentedTabs } from '../../components/silk/SilkSegmentedTabs';
import { focusDialogTrigger } from '../../components/silk/focusDialogTrigger';
import { ArchivePrinciplesView } from './ArchivePrinciplesView';
import { MobilePastTimelineEntry } from '../mobile/MobilePastTimelineEntry';
import type { PastRepositorySection } from '../mobile/types';
import type { ActionDraftContext, PracticeReflectionContext } from '../../types/future';
import type { PrincipleRevisionKind } from '../../services/principleRevision';
import { PastTimelineSearch } from './PastTimelineSearch';
import { PastTimelineStart } from './PastTimelineStart';
import {
  filterPastEntries,
  searchPastEntriesWithMatchKind,
  type PastFilters,
} from '../mobile/pastSearch';

export interface PastReadingPosition {
  timeline?: number;
  principle?: number;
  limit?: number;
  filtersOpen?: boolean;
}

interface PastRepositoryProps {
  source?: { id: string; close: () => void };
  mobileShell?: boolean;
  onPrincipleRestored?: () => void;
  initialPrincipleId?: string;
  readingPosition?: React.MutableRefObject<PastReadingPosition>;
  onOpenNow?: () => void;
  onOpenFutureAction?: (context: ActionDraftContext) => void;
  archiveMode?: boolean;
  onAppendSupplement?: (
    entryId: string,
    content: string,
    supplementId: string,
    aiVisibility: 'private' | 'allowed',
  ) => Promise<void>;
  onChangeAIVisibility?: (entryId: string, aiVisibility: 'private' | 'allowed') => Promise<void>;
  draftPassword?: string | null;
  onRelatedEntriesResolved?: (entryId: string, ids: string[]) => void | Promise<void>;
  /** Allows a deliberate cross-module handoff, such as an action that is ready to be reflected on. */
  initialSection?: PastRepositorySection;
  initialQuery?: string;
  initialFilters?: PastFilters;
  onViewChange?: (view: {
    section: PastRepositorySection;
    query: string;
    filters: PastFilters;
  }) => void;
  practiceReflectionContext?: PracticeReflectionContext | null;
  onPracticeReflectionContextDismiss?: () => void;
  onOpenFutureGoal?: (goalId: string) => void;
  language: Language;
  entries: DiaryEntry[];
  principles: Principle[];
  onAddPrinciple: import('./useArchivePrinciples').ArchivePrinciplesViewProps['onAddPrinciple'];
  onDeletePrinciple: (id: string) => void;
  onUpdatePrinciple: (principle: Principle) => void;
  onRevisePrinciple?: (
    original: Principle,
    text: string,
    revisionKind: PrincipleRevisionKind,
  ) => void | Promise<void>;
  /** @deprecated Legacy linkage is retained in storage for avatar context only. */
  patternPrincipleLinks?: PatternPrincipleLink[];
  onAddPatternPrincipleLink?: (
    patternId: string,
    principleId: string,
    relation?: PatternPrincipleRelation,
    status?: PatternPrincipleLinkStatus,
  ) => void;
  onUpdatePatternPrincipleLink?: (link: PatternPrincipleLink) => void;
  onRemovePatternPrincipleLink?: (id: string) => void;
  onSelectEntry: (entry: DiaryEntry) => void;
  onDeleteEntries: (ids: string[], retainDerivedKnowledge?: boolean) => Promise<void> | void;
}

const getSafeTimestamp = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) ? value : 0;

const TIMELINE_RENDER_BATCH_SIZE = 100;

const readingScroller = (body: HTMLElement) =>
  body.closest<HTMLElement>('.desktop-workspace') ?? body;

export const PastRepository: React.FC<PastRepositoryProps> = ({
  source,
  onOpenFutureAction,
  archiveMode = false,
  onPrincipleRestored,
  initialPrincipleId,
  readingPosition,
  mobileShell,
  onOpenNow,
  onRelatedEntriesResolved,
  onAppendSupplement,
  onChangeAIVisibility,
  draftPassword,
  initialSection,
  initialQuery = '',
  initialFilters,
  onViewChange,
  practiceReflectionContext,
  onPracticeReflectionContextDismiss,
  language,
  entries,
  principles,
  onAddPrinciple,
  onDeletePrinciple,
  onUpdatePrinciple,
  onRevisePrinciple,
  onSelectEntry,
  onDeleteEntries,
}) => {
  const processing = usePastRecordProcessing(entries, onRelatedEntriesResolved);
  const t = TRANSLATIONS[language];
  const [section, setSection] = useState<PastRepositorySection>(initialSection ?? 'timeline');
  useEffect(() => {
    if (initialSection) setSection(initialSection);
  }, [initialSection]);
  const [deleting, setDeleting] = useState(false);
  const [filters, setFilters] = useState<PastFilters>(
    initialFilters ?? { from: '', to: '', tag: '', material: '' },
  );
  const hasFilters = Object.values(filters).some(Boolean);
  const [timelineQuery, setTimelineQuery] = useState(initialQuery);
  const [timelineRenderLimit, setTimelineRenderLimit] = useState(
    () => readingPosition?.current.limit ?? TIMELINE_RENDER_BATCH_SIZE,
  );
  const listBody = useRef<HTMLElement>(null);
  const sourceBack = useRef<HTMLButtonElement>(null);
  const sourceEntryId = source?.id;
  const previousSource = useRef<string | undefined>(undefined);
  const [extractFrom, setExtractFrom] = useState<string>();
  const [savedFromExtract, setSavedFromExtract] = useState<{
    entryId: string;
    principleId?: string;
    text: string;
  }>();
  const [focusedPrincipleId, setFocusedPrincipleId] = useState<string>();
  const [principleActions, setPrincipleActions] = useState<HTMLDivElement | null>(null);

  const switchSection = (next: PastRepositorySection) => {
    // A click can arrive before the browser dispatches the last scroll event.
    if (readingPosition && listBody.current) {
      readingPosition.current[section] = readingScroller(listBody.current).scrollTop;
    }
    if (next !== 'principle') {
      setExtractFrom(undefined);
      setFocusedPrincipleId(undefined);
      if (practiceReflectionContext) onPracticeReflectionContextDismiss?.();
    } else {
      setSavedFromExtract(undefined);
    }
    setSection(next);
  };

  // Each section has its own scroll position. Keep it only while this workspace is open.
  useLayoutEffect(() => {
    const body = listBody.current;
    if (!body) return;
    const scroller = readingScroller(body);
    // Reading a linked original must not overwrite the last timeline query,
    // scroll offset or the selected section, even if that entry is off-page.
    if (sourceEntryId) {
      if (previousSource.current === sourceEntryId) return;
      scroller.scrollTop = 0;
      sourceBack.current?.focus({ preventScroll: true });
      previousSource.current = sourceEntryId;
      return;
    }
    if (previousSource.current) {
      body.parentElement
        ?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
        ?.focus({ preventScroll: true });
      previousSource.current = undefined;
    }
    if (!readingPosition) return;
    const position = readingPosition.current;
    scroller.scrollTop = position[section] ?? 0;
    const remember = () => {
      position[section] = scroller.scrollTop;
    };
    scroller.addEventListener('scroll', remember, { passive: true });
    return () => scroller.removeEventListener('scroll', remember);
  }, [section, readingPosition, mobileShell, sourceEntryId]);
  useEffect(() => {
    onViewChange?.({ section, query: timelineQuery, filters });
  }, [section, timelineQuery, filters, onViewChange]);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedEntryIds, setSelectedEntryIds] = useState<Set<string>>(() => new Set());
  const [deleteStatus, setDeleteStatus] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [retainDerivedKnowledge, setRetainDerivedKnowledge] = useState(true);
  // This is deliberately session-only: it explains the consequence of the
  // user's most recent deletion without turning a past action into permanent UI.
  const [clearedDerivedKnowledge, setClearedDerivedKnowledge] = useState(false);
  const bulkManagerRef = useRef<HTMLDialogElement>(null);
  const normalizedTimelineQuery = timelineQuery.trim();
  const hasTimelineQuery = normalizedTimelineQuery.length > 0 || hasFilters;
  const safeEntries = useMemo(() => (Array.isArray(entries) ? entries : []), [entries]);
  const showTimelineTools = safeEntries.length > 0 || hasTimelineQuery;
  const safePrinciples = useMemo(() => (Array.isArray(principles) ? principles : []), [principles]);
  const timelineResults = useMemo(() => {
    if (sourceEntryId) {
      const entry = safeEntries.find((item) => item.id === sourceEntryId);
      if (
        !entry ||
        entry.isLocked ||
        entry.isEncrypted ||
        (entry.unlockAt && entry.unlockAt > Date.now())
      )
        return [];
      return [{ entry, match: 'exact' as const }];
    }
    const active = filterPastEntries(safeEntries, filters).sort(
      (a, b) => getSafeTimestamp(b.createdAt) - getSafeTimestamp(a.createdAt),
    );
    return searchPastEntriesWithMatchKind(active, normalizedTimelineQuery);
  }, [safeEntries, normalizedTimelineQuery, filters, sourceEntryId]);
  const visibleEntryIds = useMemo(
    () => timelineResults.map(({ entry }) => entry.id),
    [timelineResults],
  );
  const renderedTimelineRows = useMemo(() => {
    const date = new Intl.DateTimeFormat(language === 'zh' ? 'zh-CN' : 'en-US', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    return timelineResults.slice(0, timelineRenderLimit).map(({ entry, match }) => {
      const timestamp = new Date(entry.createdAt);
      return {
        entry,
        match,
        id: entry.id,
        day: Number.isNaN(timestamp.getTime())
          ? undefined
          : date.format(timestamp).replaceAll('/', '.'),
      };
    });
  }, [timelineResults, timelineRenderLimit, language]);
  const hasMoreTimelineRows = timelineResults.length > renderedTimelineRows.length;
  const allVisibleSelected =
    visibleEntryIds.length > 0 && visibleEntryIds.every((id) => selectedEntryIds.has(id));

  const exitSelectionMode = useCallback(() => {
    setSelectionMode(false);
    setSelectedEntryIds(new Set());
  }, []);

  const toggleEntrySelection = useCallback((id: string) => {
    setSelectedEntryIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleSelectAll = () => {
    setSelectedEntryIds((current) => {
      const next = new Set(current);
      if (allVisibleSelected) visibleEntryIds.forEach((id) => next.delete(id));
      else visibleEntryIds.forEach((id) => next.add(id));
      return next;
    });
  };

  const handleDeleteSelected = async () => {
    if (deleting) return;
    const ids = [...selectedEntryIds];
    if (ids.length === 0) return;
    setDeleting(true);
    try {
      await onDeleteEntries(ids, retainDerivedKnowledge);
      setClearedDerivedKnowledge(!retainDerivedKnowledge);
      setDeleteStatus(
        language === 'zh'
          ? retainDerivedKnowledge
            ? `已删除 ${ids.length} 条记录，已撤回保留的理解和原则的授权。`
            : `已删除 ${ids.length} 条记录，相关理解和仅源于这些记录的原则已清理。`
          : retainDerivedKnowledge
            ? `Records deleted: ${ids.length}. Retained insights and principles are private.`
            : `Records deleted: ${ids.length}. Related insights and principles with no other source were removed.`,
      );
      setDeleteOpen(false);
      exitSelectionMode();
    } catch (error) {
      setDeleteStatus(error instanceof Error ? error.message : '删除失败，请重试');
    } finally {
      setDeleting(false);
    }
  };

  useEffect(() => {
    if (section !== 'timeline') exitSelectionMode();
  }, [section, exitSelectionMode]);

  const updateRenderLimit = (limit: number) => {
    setTimelineRenderLimit(limit);
    if (readingPosition) readingPosition.current.limit = limit;
  };
  const restartResults = () => {
    updateRenderLimit(TIMELINE_RENDER_BATCH_SIZE);
    setSelectedEntryIds(new Set());
  };

  // Managing records is a task of its own.  A native modal puts it in the
  // browser's top layer, so neither the previous page nor the main navigation
  // can remain visible or receive touches while it is open.
  useEffect(() => {
    const dialog = bulkManagerRef.current;
    if (!dialog) return;

    if (selectionMode && !dialog.open) {
      dialog.showModal();
      const previousOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = previousOverflow;
        if (dialog.open) dialog.close();
      };
    }
  }, [selectionMode]);
  const sections: { id: PastRepositorySection; label: string }[] = [
    {
      id: 'timeline' as const,
      label: language === 'zh' ? '回看' : 'Review',
    },
    {
      id: 'principle' as const,
      label: language === 'zh' ? '沉淀' : 'Insights',
    },
  ];

  const renderTimelineRows = (isManaging = false) => {
    if (timelineResults.length === 0) {
      if (source)
        return (
          <p className="mobile-past-empty" role="status">
            {language === 'zh' ? '暂时无法查看这条记录。' : 'This entry is unavailable.'}
          </p>
        );
      if (!hasTimelineQuery && onOpenNow && !isManaging)
        return <PastTimelineStart language={language} onOpenNow={onOpenNow} />;
      return (
        <p className="mobile-past-empty" tabIndex={-1} role="status" aria-live="polite">
          {hasTimelineQuery
            ? language === 'zh'
              ? '没有找到相关记录。'
              : 'No matching records found.'
            : language === 'zh'
              ? '还没有记录。'
              : 'No records yet.'}
        </p>
      );
    }

    return (
      <>
        <ul className="mobile-past-timeline__list">
          {renderedTimelineRows.map((row, index) => {
            const savedMatch =
              !source && !isManaging && savedFromExtract?.entryId === row.id
                ? (safePrinciples.find((p) =>
                    savedFromExtract.principleId
                      ? p.id === savedFromExtract.principleId
                      : p.derivedFromEntryIds?.includes(row.id) && p.text === savedFromExtract.text,
                  ) ?? { id: savedFromExtract.principleId, text: savedFromExtract.text })
                : undefined;
            return (
              <li key={row.id}>
                <MobilePastTimelineEntry
                  dayLabel={renderedTimelineRows[index - 1]?.day === row.day ? undefined : row.day}
                  extracting={extractFrom === row.id}
                  initialExpanded={Boolean(source)}
                  searchQuery={source ? '' : normalizedTimelineQuery}
                  draftPassword={draftPassword}
                  onAppendSupplement={onAppendSupplement}
                  onChangeAIVisibility={onChangeAIVisibility}
                  entry={row.entry}
                  savedPrinciple={
                    savedMatch ? { id: savedMatch.id, text: savedMatch.text } : undefined
                  }
                  onDismissSavedPrinciple={() => setSavedFromExtract(undefined)}
                  onOpenSavedPrinciple={(id) => {
                    setSavedFromExtract(undefined);
                    if (id) setFocusedPrincipleId(id);
                    switchSection('principle');
                  }}
                  onExtract={
                    source || isManaging || archiveMode
                      ? undefined
                      : () => {
                          setSavedFromExtract(undefined);
                          setExtractFrom(row.id);
                        }
                  }
                  searchMatchKind={row.match}
                  highlight={!source && !isManaging && !hasTimelineQuery && index === 0}
                  language={language}
                  selectionMode={isManaging}
                  selected={selectedEntryIds.has(row.id)}
                  onToggleSelection={toggleEntrySelection}
                />
              </li>
            );
          })}
        </ul>
        {hasMoreTimelineRows && (
          <button
            type="button"
            className="mobile-past-load-more"
            onClick={() => updateRenderLimit(timelineRenderLimit + TIMELINE_RENDER_BATCH_SIZE)}
          >
            {language === 'zh'
              ? `加载更多（剩余 ${timelineResults.length - renderedTimelineRows.length} 条）`
              : `Load more (${timelineResults.length - renderedTimelineRows.length} remaining)`}
          </button>
        )}
      </>
    );
  };

  if (source) {
    const previous = sections.find((item) => item.id === section)?.label;
    return (
      <section
        className="mobile-past-page"
        data-testid="past-page"
        onClickCapture={focusDialogTrigger}
      >
        <header className="past-section-bar past-source-heading">
          <button type="button" ref={sourceBack} onClick={source.close}>
            <ArrowLeft size={18} aria-hidden="true" />
            {previous}
          </button>
          <h2>{language === 'zh' ? '原记录' : 'Original entry'}</h2>
        </header>
        <section ref={listBody} className="mobile-past-page__body">
          <div className="mobile-past-timeline">{renderTimelineRows()}</div>
        </section>
      </section>
    );
  }

  return (
    <section
      className="mobile-past-page"
      data-testid="past-page"
      onClickCapture={focusDialogTrigger}
    >
      {processing.error && (
        <div role="alert">
          {language === 'zh'
            ? processing.error
            : 'Avatar extraction is pending; your records are saved'}{' '}
          <button type="button" onClick={processing.retry}>
            {language === 'zh' ? '重试' : 'Retry'}
          </button>
        </div>
      )}
      <div className="past-section-bar">
        <SilkSegmentedTabs<PastRepositorySection>
          label={language === 'zh' ? '过去分区' : 'Past sections'}
          tabs={sections}
          value={section}
          onChange={switchSection}
        />
        {section === 'timeline' && timelineResults.length > 0 && (
          <button
            type="button"
            className="mobile-past-selection-toggle"
            aria-label={language === 'zh' ? '选择' : 'Select'}
            title={language === 'zh' ? '选择并管理记录' : 'Select and manage entries'}
            aria-haspopup="dialog"
            onClick={() => {
              setDeleteStatus('');
              setSelectionMode(true);
            }}
          >
            <ListChecks size={20} strokeWidth={1.65} aria-hidden="true" />
          </button>
        )}
        {section === 'principle' && (
          <div className="past-section-bar__actions" ref={setPrincipleActions} />
        )}
      </div>

      <section ref={listBody} className="mobile-past-page__body">
        {section === 'timeline' && (
          <div className="mobile-past-timeline">
            <PastTimelineSearch
              language={language}
              query={timelineQuery}
              onSubmitSearch={() => {
                const body = listBody.current;
                if (!body) return;
                const first = body.querySelector<HTMLElement>(
                  '.past-record__read, .mobile-past-empty',
                );
                if (first) first.focus({ preventScroll: true });
                else body.querySelector<HTMLInputElement>('.mobile-past-search input')?.blur();
                readingScroller(body).scrollTop = 0;
              }}
              onQuery={(query) => {
                setTimelineQuery(query);
                restartResults();
              }}
              entries={safeEntries}
              filters={filters}
              showFilters={showTimelineTools}
              onFilter={(value) => {
                setFilters(value);
                restartResults();
              }}
              initialOpen={readingPosition?.current.filtersOpen}
              onOpenChange={(open) => {
                if (readingPosition) readingPosition.current.filtersOpen = open;
              }}
            />
            {hasTimelineQuery && timelineResults.length > 0 && (
              <p className="mobile-past-search-result-count" role="status">
                {language === 'zh'
                  ? `找到 ${timelineResults.length} 条记录`
                  : timelineResults.length === 1
                    ? '1 record found'
                    : `${timelineResults.length} records found`}
              </p>
            )}
            {deleteStatus && (
              <p className="mobile-past-delete-status" role="status">
                {deleteStatus}
              </p>
            )}
            {renderTimelineRows()}
          </div>
        )}

        {selectionMode && (
          <dialog
            ref={bulkManagerRef}
            className="past-bulk-editor-screen"
            aria-label={language === 'zh' ? '管理记录' : 'Manage records'}
            onCancel={(event) => {
              event.preventDefault();
              if (!deleting && !deleteOpen) exitSelectionMode();
            }}
          >
            <header className="past-bulk-editor-screen__header">
              <button
                type="button"
                aria-label={language === 'zh' ? '返回回看' : 'Back to review'}
                onClick={exitSelectionMode}
              >
                <ArrowLeft aria-hidden="true" />
              </button>
              <h2>{language === 'zh' ? '管理记录' : 'Manage records'}</h2>
              <button
                type="button"
                className="past-bulk-editor-screen__select-all"
                onClick={toggleSelectAll}
              >
                {allVisibleSelected
                  ? language === 'zh'
                    ? '取消全选'
                    : 'Deselect all'
                  : language === 'zh'
                    ? '全选'
                    : 'Select all'}
              </button>
            </header>
            <div className="past-bulk-editor-screen__content">
              <p className="past-bulk-editor-screen__count" aria-live="polite">
                <span>
                  {language === 'zh'
                    ? `已选 ${selectedEntryIds.size} 条`
                    : `${selectedEntryIds.size} selected`}
                </span>
                {hasMoreTimelineRows && (
                  <small>
                    {language === 'zh'
                      ? `全选共 ${visibleEntryIds.length} 条，含未展开的记录`
                      : `All ${visibleEntryIds.length} results, including those not yet shown.`}
                  </small>
                )}
              </p>
              {renderTimelineRows(true)}
            </div>
            <footer className="past-bulk-editor-screen__footer">
              <SilkButton
                variant="danger"
                type="button"
                disabled={deleting || selectedEntryIds.size === 0}
                aria-haspopup="dialog"
                onClick={() => {
                  setRetainDerivedKnowledge(true);
                  setDeleteStatus('');
                  setDeleteOpen(true);
                }}
              >
                <Trash2 aria-hidden="true" />
                {language === 'zh'
                  ? `删除 ${selectedEntryIds.size} 条`
                  : `Delete ${selectedEntryIds.size}`}
              </SilkButton>
            </footer>
            {deleteOpen && (
              <PastActionDialog
                title={
                  language === 'zh'
                    ? `删除 ${selectedEntryIds.size} 条记录？`
                    : `Delete ${selectedEntryIds.size} records?`
                }
                onCancel={() => setDeleteOpen(false)}
                busy={deleting}
              >
                <p>
                  {language === 'zh'
                    ? '原文、素材、补充及补充草稿将永久删除。'
                    : 'Originals, attachments, supplements and their drafts will be permanently deleted.'}
                </p>
                <label>
                  <input
                    type="checkbox"
                    checked={retainDerivedKnowledge}
                    disabled={deleting}
                    onChange={(event) => setRetainDerivedKnowledge(event.target.checked)}
                  />
                  {language === 'zh'
                    ? '保留相关理解和原则，撤回授权'
                    : 'Keep related insights and principles private'}
                </label>
                {!retainDerivedKnowledge && (
                  <p>
                    {language === 'zh'
                      ? '相关理解和仅源于这些记录的原则也将删除。'
                      : 'Related insights and principles with no other source will also be deleted.'}
                  </p>
                )}
                {deleteStatus && <p role="alert">{deleteStatus}</p>}
                <div className="past-action-dialog__actions">
                  <SilkButton
                    variant="secondary"
                    data-cancel
                    disabled={deleting}
                    onClick={() => setDeleteOpen(false)}
                  >
                    {language === 'zh' ? '取消' : 'Cancel'}
                  </SilkButton>
                  <SilkButton variant="danger" disabled={deleting} onClick={handleDeleteSelected}>
                    {language === 'zh' ? (deleting ? '删除中…' : '确认删除') : 'Delete'}
                  </SilkButton>
                </div>
              </PastActionDialog>
            )}
          </dialog>
        )}

        {(section === 'principle' || extractFrom) && (
          <div className="mobile-past-experience">
            <ArchivePrinciplesView
              onPrincipleRestored={onPrincipleRestored}
              onPrincipleSaved={(saved) => {
                if (extractFrom) {
                  setSavedFromExtract({
                    entryId: extractFrom,
                    principleId: saved.id,
                    text: saved.text,
                  });
                }
              }}
              initialPrincipleId={focusedPrincipleId ?? initialPrincipleId}
              initialSourceId={extractFrom}
              onManagementChange={(open) => {
                if (!open) setExtractFrom(undefined);
              }}
              actionsHost={principleActions}
              entries={safeEntries}
              onOpenFutureAction={onOpenFutureAction}
              language={language}
              t={t}
              principles={safePrinciples}
              onAddPrinciple={onAddPrinciple}
              onDeletePrinciple={onDeletePrinciple}
              onUpdatePrinciple={onUpdatePrinciple}
              onRevisePrinciple={onRevisePrinciple}
              displayFirst={!archiveMode}
              practiceReflectionContext={extractFrom ? null : practiceReflectionContext}
              onPracticeReflectionContextDismiss={onPracticeReflectionContextDismiss}
              emptyReason={clearedDerivedKnowledge ? 'source-deletion' : undefined}
            />
          </div>
        )}
      </section>
    </section>
  );
};
