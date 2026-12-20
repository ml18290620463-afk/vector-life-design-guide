import { reviewExpired } from '../../../services/avatarReviewExpiry';
import { filterMemoryArchive } from './filterMemoryArchive';
import { useAvatarLanguage } from '../../../hooks/useSharedLanguage';
import type { DiaryEntry } from '../../../types';
import { selfMemoryVoice } from '../../../services/avatarMemoryVoice';
import React, { useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import type { CognitiveObject } from '../types';
import type { AvatarOntologySnapshot } from '../../../services/avatarOntologyStore';
import {
  archiveScope as archiveScopeForMemory,
  archiveRevisions,
  visibleArchiveIds,
  reviewArchiveCognition,
} from '../../../services/avatarOntologyArchive';
import { AvatarMemoryTags } from './AvatarMemoryTags';
import { AvatarMemoryDetail } from './AvatarMemoryDetail';
import { AvatarMemoryCandidateCard } from './AvatarMemoryCandidateCard';
import { AvatarInboxProposals } from './AvatarInboxProposals';
import { AvatarPortraitFeed } from './AvatarPortraitFeed';
import { AvatarMemoryChanges } from './AvatarMemoryChanges';
import { setAvatarGuardrailEnabled } from '../../../services/avatarGuardrail';

import {
  PATTERN_DIMENSIONS,
  SELF_DIMENSIONS,
  type ArchiveScope,
  type MemoryDimension as Dimension,
} from './avatarMemoryDimensions';

export function AvatarMemoryLibrary({
  graph,
  inboxProposals = [],
  onConfirmInboxProposal,
  onRejectInboxProposal,
  onDiscussMemory,
  entries = [],
  onRefresh,
  showToast,
  onRevise,
  onSelectEntry,
}: {
  graph: AvatarOntologySnapshot;
  inboxProposals?: import('../../../services/avatarReviewInbox').AvatarReviewProposal[];
  onConfirmInboxProposal?: (
    proposalId: string,
    aiVisible: boolean,
    confirmedRevision?: { previousObjectId: string; reason: string },
  ) => Promise<{ becameConfirmed: boolean }>;
  onRejectInboxProposal?: (proposalId: string) => Promise<void>;
  onDiscussMemory?: (memory: CognitiveObject) => void;
  entries?: DiaryEntry[];
  onRefresh: () => void;
  showToast: (message: string) => void;
  onAdd?: () => void;
  onRevise: (memory: CognitiveObject, statement: string) => Promise<void>;
  onSelectEntry?: (entryId: string) => void;
}) {
  const { language, t } = useAvatarLanguage();
  const [reviewQueueIds, setReviewQueueIds] = useState<string[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [converted, setConverted] = useState<string[]>([]);
  const [archiveScope, setArchiveScope] = useState<ArchiveScope>('self');
  const [selectedDimension, setSelectedDimension] = useState<Dimension | null>(null);
  const [expanded, setExpanded] = useState(false);
  const searchButton = useRef<HTMLButtonElement>(null);
  const [query, setQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [pendingOpen, setPendingOpen] = useState(false);
  const [reviewingInbox, setReviewingInbox] = useState(false);
  const [selected, setSelected] = useState<CognitiveObject | null>(null);
  const visibleIds = visibleArchiveIds(graph, entries);
  const allMemories = graph.objects.filter(
    (memory) =>
      visibleIds.has(memory.id) &&
      (memory.status !== 'candidate' || !reviewExpired(memory)) &&
      // Only hide a stale candidate until the refreshed archive arrives.
      (memory.status !== 'candidate' || !converted.includes(memory.id)) &&
      ['candidate', 'confirmed', 'retained_after_source_delete'].includes(memory.status),
  );
  const observingCandidates = allMemories.filter(
    (memory) =>
      memory.status === 'candidate' &&
      memory.domain === 'my_understanding' &&
      !memory.evidenceGate.isReadyForConfirmation,
  );
  const pending = allMemories.filter(
    (memory) =>
      memory.status === 'candidate' && !observingCandidates.some((obs) => obs.id === memory.id),
  );
  const totalPendingCount = pending.length + inboxProposals.length;
  const showingPending = pendingOpen && totalPendingCount > 0;
  const matchesQuery = (text: string) => text.toLowerCase().includes(query.trim().toLowerCase());
  const isDetail = selectedDimension !== null;
  const libraryRef = useRef<HTMLElement>(null);
  const categoryBack = useRef<HTMLButtonElement>(null);
  const categoryPosition = useRef<{ id: Dimension; scrollTop: number } | null>(null);
  useLayoutEffect(() => {
    const library = libraryRef.current;
    const position = categoryPosition.current;
    if (!library || !position) return;
    if (isDetail) {
      library.scrollTop = 0;
      categoryBack.current?.focus({ preventScroll: true });
    } else {
      const category = library.querySelector<HTMLButtonElement>(
        `[data-dimension="${position.id}"]`,
      );
      // A query entered in a category continues across the library on return.
      library.scrollTop = category ? position.scrollTop : 0;
      (category ?? library.querySelector<HTMLInputElement>('input[type="search"]'))?.focus({
        preventScroll: true,
      });
      categoryPosition.current = null;
    }
  }, [isDetail]);
  useLayoutEffect(() => {
    if (showingPending) {
      libraryRef.current?.scrollTo?.(0, 0);
      categoryBack.current?.focus({ preventScroll: true });
    }
  }, [showingPending]);
  const searching = query.trim().length > 0 || selectedTag !== null;
  const history = archiveScope === 'changes' && !showingPending;
  const revisions = history ? archiveRevisions(graph, visibleIds) : [];
  const { confirmed, inCategory, tags, pool, visible, changes, proposals } = filterMemoryArchive({
    archiveScope,
    allMemories,
    pending,
    selectedDimension,
    selectedTag,
    revisions,
    graph,
    inboxProposals,
    showingPending,
    matchesQuery,
    searching,
  });
  const stagedMemories = allMemories
    .filter(
      (memory) =>
        memory.status === 'confirmed' &&
        memory.validity.mode === 'staged' &&
        archiveScopeForMemory(memory) === archiveScope,
    )
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  const portraitMemories = allMemories
    .filter(
      (memory) =>
        memory.status !== 'candidate' &&
        memory.validity.mode !== 'staged' &&
        archiveScopeForMemory(memory) === archiveScope,
    )
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  const resetFilters = () => {
    setSelectedTag(null);
    setQuery('');
    setExpanded(false);
  };
  useLayoutEffect(() => {
    if (pendingOpen && !totalPendingCount) {
      setPendingOpen(false);
      setReviewingInbox(false);
      resetFilters();
    }
  }, [pendingOpen, totalPendingCount]);
  const changeScope = (scope: ArchiveScope) => {
    if (scope !== archiveScope && (history || scope === 'changes')) resetFilters();
    setArchiveScope(scope);
    setSelectedDimension(null);
    setPendingOpen(false);
  };
  const openDimension = (dimension: Dimension) => {
    categoryPosition.current = { id: dimension, scrollTop: libraryRef.current?.scrollTop ?? 0 };
    resetFilters();
    setSelectedDimension(dimension);
  };
  const visibleCandidates = showingPending ? visible : [];
  const showMemoryList = !history && (showingPending || isDetail || searching);
  const compact = isDetail || showingPending;
  const canSearch =
    searching ||
    (history ? revisions.length > 0 : showingPending ? totalPendingCount > 1 : pool.length > 0);
  const showSearch = canSearch && (!compact || expanded || searching);
  const closeSearch = () => {
    resetFilters();
    searchButton.current?.focus();
  };

  const previousStatementFor = (memory: CognitiveObject) => {
    if (!memory.pendingRevision) return null;
    const prev = graph.objects.find((item) => item.id === memory.pendingRevision!.previousObjectId);
    return prev && visibleIds.has(prev.id) ? selfMemoryVoice(prev.statement) : null;
  };
  const saveMemory = async (
    memory: CognitiveObject,
    statement: string,
    status: 'confirmed' | 'rejected',
    aiVisible = false,
    confirmedRevision?: { previousObjectId: string; reason: string },
  ) => {
    if (saving) return;
    setSaving(true);
    try {
      if (status === 'confirmed' && statement.trim() !== memory.statement.trim()) {
        await onRevise(memory, statement);
        setSelected(null);
        return;
      }
      await reviewArchiveCognition(
        graph,
        memory,
        status,
        status === 'confirmed' ? aiVisible : false,
        confirmedRevision,
      );
      if (memory.status === 'candidate') setConverted((ids) => [...ids, memory.id]);
      if (reviewQueueIds) {
        const remainingIds = reviewQueueIds.filter((id) => id !== memory.id);
        const nextCandidate = remainingIds
          .map((id) => visibleCandidates.find((item) => item.id === id))
          .find((item): item is CognitiveObject => Boolean(item));
        setReviewQueueIds(nextCandidate ? remainingIds : null);
        setSelected(nextCandidate ?? null);
      } else {
        setSelected(null);
      }
      onRefresh();
      showToast(
        status === 'confirmed'
          ? t('记忆已更新')
          : memory.status === 'candidate'
            ? memory.pendingRevision
              ? t('已保留原说法', 'Kept original view')
              : t('已忽略')
            : t('已忘记'),
      );
    } catch {
      showToast(t('保存失败，请重试', 'Save failed. Please try again.'));
    } finally {
      setSaving(false);
    }
  };
  const supersede = async (statement: string) => {
    if (!selected || saving) return;
    setSaving(true);
    try {
      await onRevise(selected, statement);
      setSelected(null);
      onRefresh();
    } catch {
      showToast(t('保存失败，请重试', 'Save failed. Please try again.'));
    } finally {
      setSaving(false);
    }
  };
  const toggleGuardrail = async (memory: CognitiveObject, enabled: boolean) => {
    if (saving) return;
    setSaving(true);
    try {
      await setAvatarGuardrailEnabled(graph.revision, memory.id, enabled);
      setSelected(null);
      onRefresh();
      showToast(
        t(
          enabled ? '个人护栏已启用' : '个人护栏已关闭',
          enabled ? 'Personal reminder enabled' : 'Personal reminder disabled',
        ),
      );
    } catch {
      showToast(t('资料已更新，请刷新后重试', 'Data changed. Refresh and try again.'));
    } finally {
      setSaving(false);
    }
  };
  const detailDimension =
    archiveScope === 'self'
      ? SELF_DIMENSIONS.find((item) => item.id === selectedDimension)
      : PATTERN_DIMENSIONS.find((item) => item.id === selectedDimension);
  return (
    <section ref={libraryRef} className="avatar-library" aria-label={t('记忆库')}>
      {!compact && (
        <nav className="avatar-self-categories avatar-library__scopes" aria-label={t('记忆库范围')}>
          {(
            [
              { id: 'self', label: t('关于我') },
              { id: 'pattern', label: t('我的认识') },
              { id: 'changes', label: t('我的变化') },
            ] as const
          ).map((item) => (
            <button
              type="button"
              key={item.id}
              aria-pressed={archiveScope === item.id}
              onClick={() => changeScope(item.id)}
            >
              {t(item.label)}
            </button>
          ))}
        </nav>
      )}
      {compact && (
        <div className="avatar-library__detail-heading">
          <button
            type="button"
            ref={categoryBack}
            className="avatar-library__back"
            aria-label={showingPending ? t('返回记忆库') : t('返回')}
            onClick={() => {
              if (showingPending) {
                resetFilters();
                setPendingOpen(false);
              } else {
                setSelectedDimension(null);
                setExpanded(false);
              }
            }}
          >
            <ChevronLeft size={16} aria-hidden="true" />
            {showingPending ? t('记忆档案') : archiveScope === 'self' ? t('关于我') : t('我的认识')}
          </button>
          <h2>{showingPending ? t('待确认') : t(detailDimension?.label ?? '')}</h2>
          {canSearch && (
            <button
              className="avatar-library__search-toggle"
              ref={searchButton}
              type="button"
              aria-expanded={showSearch}
              aria-label={showSearch ? t('关闭搜索', 'Close search') : t('搜索记忆')}
              onClick={() => (showSearch ? closeSearch() : setExpanded(true))}
            >
              {showSearch ? <X size={16} /> : <Search size={16} />}
            </button>
          )}
        </div>
      )}
      {showSearch && (
        <div className="avatar-library__toolbar">
          <Search size={16} strokeWidth={1.6} aria-hidden="true" />
          <input
            type="search"
            autoFocus={compact && expanded}
            aria-label={t('搜索记忆')}
            placeholder={
              history
                ? t('搜索变化', 'Search revisions')
                : showingPending
                  ? t('搜索待确认记忆', 'Search pending memories')
                  : isDetail
                    ? t('在当前分类中搜索', 'Search this category')
                    : t('搜索整个记忆库', 'Search all memories')
            }
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key !== 'Escape' || event.nativeEvent.isComposing) return;
              event.preventDefault();
              closeSearch();
            }}
          />
        </div>
      )}
      {tags.length > 0 && (
        <AvatarMemoryTags
          key={showingPending ? 'pending' : (selectedDimension ?? archiveScope)}
          tags={tags}
          selectedTag={selectedTag}
          onSelect={(tag) => {
            setSelectedTag(tag);
          }}
        />
      )}
      {!compact && searching && (
        <div className="avatar-library__results">
          <span>{history ? t('我的变化') : t('搜索结果')}</span>
          <button type="button" onClick={resetFilters}>
            {t('清除筛选', 'Clear filters')}
          </button>
        </div>
      )}
      {!compact && !searching && totalPendingCount > 0 && (
        <button
          type="button"
          className="avatar-library__pending"
          onClick={() => {
            resetFilters();
            setPendingOpen(true);
            setReviewingInbox(inboxProposals.length > 0);
          }}
        >
          {t('待确认')} · {totalPendingCount}
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      )}
      {showingPending && proposals.length > 0 && !reviewingInbox && (
        <button
          className="avatar-library__row"
          type="button"
          onClick={() => setReviewingInbox(true)}
        >
          {t('查看待确认记忆', 'Review memories')} · {proposals.length}
          <ChevronRight size={16} />
        </button>
      )}
      {showingPending && reviewingInbox && proposals.length > 0 && (
        <AvatarInboxProposals
          graph={graph}
          key={proposals[0].id}
          onClose={() => {
            setReviewingInbox(false);
            setPendingOpen(false);
            resetFilters();
          }}
          proposals={proposals}
          saving={saving}
          t={t}
          setSaving={setSaving}
          showToast={showToast}
          onRejectProposal={onRejectInboxProposal}
          onConfirmProposal={onConfirmInboxProposal}
        />
      )}
      {showingPending && visibleCandidates.length > 1 && (
        <div className="avatar-library__candidate-actions">
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              setReviewQueueIds(visibleCandidates.map((item) => item.id));
              setSelected(visibleCandidates[0]);
            }}
          >
            {t('逐条审核', 'Review one by one')} ({visibleCandidates.length})
          </button>
        </div>
      )}
      {!showingPending && (
        <AvatarPortraitFeed
          stagedMemories={stagedMemories.slice(0, 1)}
          portraitMemories={portraitMemories.slice(0, 1)}
          observingCandidates={
            archiveScope === 'pattern' && !isDetail && !searching ? observingCandidates : []
          }
          showPortrait={!isDetail && !searching && archiveScope !== 'changes'}
          t={t}
          onSelect={setSelected}
          onDiscussMemory={onDiscussMemory}
        />
      )}
      {!showingPending && !isDetail && !searching && archiveScope !== 'changes' && (
        <div
          className="avatar-library__dimension-grid avatar-library__directory"
          aria-label={archiveScope === 'self' ? t('关于我的内部维度') : t('我的认识的内部维度')}
        >
          {(archiveScope === 'self' ? SELF_DIMENSIONS : PATTERN_DIMENSIONS).map((item) => {
            const matches = confirmed.filter((memory) => inCategory(memory, item.id));
            return (
              <button
                key={item.id}
                type="button"
                data-dimension={item.id}
                className="avatar-library__dimension-card"
                onClick={() => openDimension(item.id)}
              >
                <span className="avatar-library__dimension-card-title">
                  {t(item.label)}
                  {matches.length > 0 && (
                    <small>
                      {matches.length} {t('条', 'items')}
                    </small>
                  )}
                </span>
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            );
          })}
        </div>
      )}
      {!showingPending && archiveScope === 'changes' && (
        <AvatarMemoryChanges
          searching={searching}
          changes={changes}
          graph={graph}
          entries={entries}
          language={language}
          t={t}
          onSelectEntry={onSelectEntry}
        />
      )}
      {showMemoryList && (
        <div
          className="avatar-library__memories"
          aria-label={showingPending ? t('待确认记忆') : t('已确认记忆')}
        >
          {visible.length === 0 && proposals.length === 0 && (
            <p role="status" className="avatar-library__empty">
              {searching ? t('没有匹配的记忆') : t('暂无内容', 'Nothing here yet')}
            </p>
          )}
          {visible.map((memory) =>
            memory.status === 'candidate' ? (
              <AvatarMemoryCandidateCard
                key={memory.id}
                memory={memory}
                saving={saving}
                onInspect={() => setSelected(memory)}
              />
            ) : (
              <button
                key={memory.id}
                type="button"
                className="avatar-library__row"
                onClick={() => setSelected(memory)}
              >
                <span className="avatar-library__row-content">
                  <span>{selfMemoryVoice(memory.statement)}</span>
                  {memory.status === 'retained_after_source_delete' ? (
                    <small className="avatar-library__retained">
                      {t('已保留 · 原始经历已删除')}
                    </small>
                  ) : null}
                </span>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            ),
          )}
        </div>
      )}
      {selected &&
        allMemories.some((item) => item.id === selected.id && item.status === selected.status) && (
          <AvatarMemoryDetail
            key={selected.id}
            busy={saving}
            memory={selected}
            previousStatement={previousStatementFor(selected)}
            entries={entries}
            onSelectEntry={onSelectEntry}
            onClose={() => {
              setSelected(null);
              setReviewQueueIds(null);
            }}
            onSave={(statement, status, aiVisible) =>
              saveMemory(selected, statement, status, Boolean(aiVisible), selected.pendingRevision)
            }
            onSupersede={supersede}
            onToggleGuardrail={(enabled) => void toggleGuardrail(selected, enabled)}
          />
        )}
    </section>
  );
}
