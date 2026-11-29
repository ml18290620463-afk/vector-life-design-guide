import '../../styles/lazy/past.css';
import { usePastRecordProcessing } from './usePastRecordProcessing';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Search, Trash2, X } from 'lucide-react';
import { TRANSLATIONS } from '../../constants';
import type {
  DiaryEntry,
  Language,
  PatternPrincipleLink,
  PatternPrincipleLinkStatus,
  PatternPrincipleRelation,
  Principle,
  PrincipleApplication,
  Theme,
} from '../../types';
import { PastActionDialog } from '../../components/PastActionDialog';
import { SilkButton } from '../../components/silk/SilkButton';
import { SilkSegmentedTabs } from '../../components/silk/SilkSegmentedTabs';
import { ArchivePrinciplesView } from '../../components/ArchivePrinciplesView';
import { MobilePastTimelineEntry } from './MobilePastTimelineEntry';
import type { PastRepositorySection } from './types';
import type { ActionDraftContext, PracticeReflectionContext } from '../../types/future';
import type { PrincipleRevisionKind } from '../../services/principleRevision';
import { currentPrinciples } from '../../services/principleRevision';
import { filterPastEntries, searchPastEntriesWithMatchKind } from './pastSearch';

interface PastRepositoryProps {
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
  onViewChange?: (view: { section: PastRepositorySection; query: string }) => void;
  practiceReflectionContext?: PracticeReflectionContext | null;
  onPracticeReflectionContextDismiss?: () => void;
  /** @deprecated Past no longer opens the avatar; retained for call-site compatibility. */
  onOpenAvatar?: () => void;
  onOpenFutureGoal?: (goalId: string) => void;
  language: Language;
  theme?: Theme;
  entries: DiaryEntry[];
  principles: Principle[];
  onAddPrinciple: (
    text: string,
    year: number,
    showOnHome: boolean,
    derivedFromEntryIds?: string[],
    application?: PrincipleApplication,
    sourcePatternIds?: string[],
    tags?: string[],
    derivedFromPracticeIds?: string[],
  ) => void;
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

const getSourceDateLabel = (value: number, language: Language) =>
  new Date(value).toLocaleDateString(language === 'zh' ? 'zh-CN' : 'en-US');

const getSafeTimestamp = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) ? value : 0;

const TIMELINE_RENDER_BATCH_SIZE = 100;

export const PastRepository: React.FC<PastRepositoryProps> = ({
  onOpenFutureAction,
  archiveMode = false,
  onRelatedEntriesResolved,
  onAppendSupplement,
  onChangeAIVisibility,
  draftPassword,
  initialSection,
  initialQuery = '',
  onViewChange,
  practiceReflectionContext,
  onPracticeReflectionContextDismiss,
  language,
  theme = 'dark',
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
  const [filters, setFilters] = useState({ from: '', to: '', tag: '', material: '' });
  const hasFilters = Object.values(filters).some(Boolean);
  const [timelineQuery, setTimelineQuery] = useState(initialQuery);
  const [timelineRenderLimit, setTimelineRenderLimit] = useState(TIMELINE_RENDER_BATCH_SIZE);
  useEffect(() => {
    onViewChange?.({ section, query: timelineQuery });
  }, [section, timelineQuery, onViewChange]);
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
  const safePrinciples = useMemo(() => (Array.isArray(principles) ? principles : []), [principles]);
  const activePrinciples = useMemo(() => currentPrinciples(safePrinciples), [safePrinciples]);
  const timelineResults = useMemo(() => {
    const active = filterPastEntries(safeEntries, filters).sort(
      (a, b) => getSafeTimestamp(b.createdAt) - getSafeTimestamp(a.createdAt),
    );
    return searchPastEntriesWithMatchKind(active, normalizedTimelineQuery);
  }, [safeEntries, normalizedTimelineQuery, filters]);
  const visibleEntryIds = useMemo(
    () => timelineResults.map(({ entry }) => entry.id),
    [timelineResults],
  );
  const timelineRows = timelineResults.map(({ entry, match }) => ({
    entry,
    match,
    id: entry.id,
    createdAt: entry.createdAt,
  }));
  const renderedTimelineRows = timelineRows.slice(0, timelineRenderLimit);
  const hasMoreTimelineRows = timelineRows.length > renderedTimelineRows.length;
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
            ? `已删除 ${ids.length} 条记录；分身已形成的理解与已确认沉淀已保留。`
            : `已删除 ${ids.length} 条记录；分身已形成的理解与已确认沉淀已同步清理。`
          : retainDerivedKnowledge
            ? `Deleted ${ids.length} records; avatar understandings and my principles were kept.`
            : `Deleted ${ids.length} records; avatar understandings and my principles were removed.`,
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

  useEffect(() => {
    setTimelineRenderLimit(TIMELINE_RENDER_BATCH_SIZE);
    setSelectedEntryIds(new Set());
  }, [normalizedTimelineQuery, filters]);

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
    if (timelineRows.length === 0) {
      return (
        <p className="mobile-past-empty" role="status" aria-live="polite">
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
          {renderedTimelineRows.map((row, index) => (
            <React.Fragment key={row.id}>
              {(index === 0 ||
                getSourceDateLabel(row.createdAt, language) !==
                  getSourceDateLabel(renderedTimelineRows[index - 1].createdAt, language)) && (
                <li className="mobile-past-date-group">
                  <h3>{getSourceDateLabel(row.createdAt, language)}</h3>
                </li>
              )}
              <li key={row.id}>
                <MobilePastTimelineEntry
                  searchQuery={normalizedTimelineQuery}
                  draftPassword={draftPassword}
                  onAppendSupplement={onAppendSupplement}
                  onChangeAIVisibility={onChangeAIVisibility}
                  entry={row.entry}
                  searchMatchKind={row.match}
                  highlight={!isManaging && !hasTimelineQuery && index === 0}
                  language={language}
                  selectionMode={isManaging}
                  selected={selectedEntryIds.has(row.id)}
                  onToggleSelection={toggleEntrySelection}
                />
              </li>
            </React.Fragment>
          ))}
        </ul>
        {hasMoreTimelineRows && (
          <button
            type="button"
            className="mobile-past-load-more"
            onClick={() => setTimelineRenderLimit((limit) => limit + TIMELINE_RENDER_BATCH_SIZE)}
          >
            {language === 'zh'
              ? `加载更多（剩余 ${timelineRows.length - renderedTimelineRows.length} 条）`
              : `Load more (${timelineRows.length - renderedTimelineRows.length} remaining)`}
          </button>
        )}
      </>
    );
  };

  return (
    <section className="mobile-past-page" data-testid="past-page">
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
      <SilkSegmentedTabs<PastRepositorySection>
        className="mobile-past-page__segments"
        label={language === 'zh' ? '过去分区' : 'Past sections'}
        tabs={sections}
        value={section}
        onChange={setSection}
      />

      <section className="mobile-past-page__body">
        {section === 'timeline' && (
          <div className="mobile-past-timeline">
            <div className="mobile-past-search-row">
              <div className="mobile-past-search">
                <Search className="h-4 w-4" aria-hidden="true" />
                <input
                  type="text"
                  aria-label={language === 'zh' ? '搜索记录' : 'Search records'}
                  value={timelineQuery}
                  onChange={(event) => {
                    setTimelineQuery(event.target.value);
                    setSelectedEntryIds(new Set());
                  }}
                  placeholder={language === 'zh' ? '搜索关键词或标签' : 'Search keywords or tags'}
                />
                {timelineQuery.length > 0 && (
                  <button
                    type="button"
                    className="mobile-past-search__clear"
                    aria-label={language === 'zh' ? '清除搜索' : 'Clear search'}
                    onClick={() => {
                      setTimelineQuery('');
                      setSelectedEntryIds(new Set());
                    }}
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
              <button
                type="button"
                className="mobile-past-selection-toggle"
                onClick={() => {
                  setDeleteStatus('');
                  setSelectionMode(true);
                }}
              >
                {language === 'zh' ? '选择' : 'Select'}
              </button>
            </div>
            <details className="past-search-filters">
              <summary>
                {language === 'zh' ? '筛选' : 'Filter'}
                {hasFilters ? ' · 已启用' : ''}
              </summary>
              <div className="past-search-filters__fields">
                <label>
                  开始日期
                  <input
                    type="date"
                    value={filters.from}
                    onChange={(e) => setFilters({ ...filters, from: e.target.value })}
                  />
                </label>
                <label>
                  结束日期
                  <input
                    type="date"
                    value={filters.to}
                    onChange={(e) => setFilters({ ...filters, to: e.target.value })}
                  />
                </label>
                <label>
                  标签
                  <select
                    value={filters.tag}
                    onChange={(e) => setFilters({ ...filters, tag: e.target.value })}
                  >
                    <option value="">全部标签</option>
                    {Array.from(new Set(safeEntries.flatMap((e) => e.tags ?? [])))
                      .sort()
                      .map((tag) => (
                        <option key={tag}>{tag}</option>
                      ))}
                  </select>
                </label>
                <label>
                  素材类型
                  <select
                    value={filters.material}
                    onChange={(e) => setFilters({ ...filters, material: e.target.value })}
                  >
                    <option value="">全部类型</option>
                    <option value="text">纯文字</option>
                    <option value="image">图片</option>
                    <option value="audio">音频</option>
                    <option value="video">视频</option>
                    <option value="link">链接</option>
                  </select>
                </label>
              </div>
              {filters.from && filters.to && filters.from > filters.to && (
                <p role="alert">开始日期不能晚于结束日期。</p>
              )}
              {hasFilters && (
                <button
                  type="button"
                  onClick={() => setFilters({ from: '', to: '', tag: '', material: '' })}
                >
                  清除筛选
                </button>
              )}
            </details>
            {hasTimelineQuery && (
              <p className="mobile-past-search-result-count" role="status">
                {language === 'zh'
                  ? `找到 ${timelineRows.length} 条记录`
                  : `${timelineRows.length} records found`}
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
              <div>
                <p>{language === 'zh' ? '回看' : 'Review'}</p>
                <h2>{language === 'zh' ? '管理记录' : 'Manage records'}</h2>
              </div>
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
                {language === 'zh'
                  ? `已选 ${selectedEntryIds.size} 条`
                  : `${selectedEntryIds.size} selected`}
              </p>
              {renderTimelineRows(true)}
            </div>
            <footer className="past-bulk-editor-screen__footer">
              <SilkButton
                variant="danger"
                type="button"
                disabled={deleting || selectedEntryIds.size === 0}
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
                <p>{language === 'zh' ? '删除后无法恢复。' : 'This cannot be undone.'}</p>
                <label>
                  <input
                    type="checkbox"
                    checked={retainDerivedKnowledge}
                    disabled={deleting}
                    onChange={(event) => setRetainDerivedKnowledge(event.target.checked)}
                  />
                  {language === 'zh'
                    ? '保留分身已形成的理解与已确认沉淀'
                    : 'Keep avatar understandings and confirmed insights'}
                </label>
                {!retainDerivedKnowledge && (
                  <p>
                    {language === 'zh'
                      ? '分身已形成的理解与已确认沉淀也将同步清理。'
                      : 'Avatar understandings and confirmed insights will also be removed.'}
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

        {section === 'principle' && (
          <div className="mobile-past-experience">
            <ArchivePrinciplesView
              onOpenFutureAction={onOpenFutureAction}
              theme={theme}
              language={language}
              t={t}
              principles={safePrinciples}
              onAddPrinciple={onAddPrinciple}
              onDeletePrinciple={onDeletePrinciple}
              onUpdatePrinciple={onUpdatePrinciple}
              onRevisePrinciple={onRevisePrinciple}
              displayFirst={!archiveMode}
              practiceReflectionContext={practiceReflectionContext}
              onPracticeReflectionContextDismiss={onPracticeReflectionContextDismiss}
              emptyReason={clearedDerivedKnowledge ? 'source-deletion' : undefined}
            />
          </div>
        )}
      </section>
    </section>
  );
};
