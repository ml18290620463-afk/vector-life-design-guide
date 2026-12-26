import type { Reading } from '../../../services/avatarReadings';
import { AvatarReadingList } from './AvatarReadingList';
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
  readings,
  onAsk,
  historyView = false,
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
  readings?: Reading[];
  onAsk?: (reading: Reading) => void;
  historyView?: boolean;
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
  const [selectedDimension, setSelectedDimension] = useState<Dimension | null>(null);
  const archiveScope: ArchiveScope = historyView
    ? 'changes'
    : PATTERN_DIMENSIONS.some((item) => item.id === selectedDimension)
      ? 'pattern'
      : 'self';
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
      (!readings || memory.status === 'candidate' || readings.some((r) => r.id === memory.id)) &&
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
  // Open the queue in the same newest-first order as the visible cards.
  const pending = allMemories
    .filter(
      (memory) =>
        memory.status === 'candidate' && !observingCandidates.some((obs) => obs.id === memory.id),
    )
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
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
    .filter((memory) => memory.status === 'confirmed' && memory.validity.mode === 'staged')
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
  const openDimension = (dimension: Dimension) => {
    searchPosition.current = null;
    categoryPosition.current = { id: dimension, scrollTop: libraryRef.current?.scrollTop ?? 0 };
    resetFilters();
    setSelectedDimension(dimension);
  };
  const visibleCandidates = showingPending ? visible : [];
  // A mixed queue continues with the first remaining candidate only after the
  // last inbox proposal has been reviewed. Never confirm on transition.
  useLayoutEffect(() => {
    if (!showingPending || !reviewingInbox || inboxProposals.length || saving) return;
    setReviewingInbox(false);
    if (pending.length) {
      setReviewQueueIds(pending.map((m) => m.id));
      setSelected(pending[0]);
    }
  }, [showingPending, reviewingInbox, inboxProposals.length, saving, pending]);
  const showMemoryList = !history && (showingPending || isDetail || searching);
  const compact = isDetail || showingPending;
  const canSearch =
    searching ||
    (history ? revisions.length > 0 : showingPending ? totalPendingCount > 1 : pool.length > 0);
  const showSearch = canSearch && (expanded || searching);
  const searchPosition = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (!showSearch && searchPosition.current !== null) {
      if (libraryRef.current) libraryRef.current.scrollTop = searchPosition.current;
      searchPosition.current = null;
    }
  }, [showSearch]);
  const closeSearch = () => {
    resetFilters();
    searchButton.current?.focus({ preventScroll: true });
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
        // Edited wording is a new proposal, not an accepted memory.
        setSelected(null);
        setReviewQueueIds(null);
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
  const openSearch = () => {
    searchPosition.current = libraryRef.current?.scrollTop ?? 0;
    setExpanded(true);
  };
  const toggle = canSearch && (
    <button
      className="avatar-library__search-toggle"
      ref={searchButton}
      type="button"
      aria-expanded={showSearch}
      aria-label={showSearch ? t('关闭搜索', 'Close search') : t('搜索记忆')}
      onClick={() => (showSearch ? closeSearch() : openSearch())}
    >
      {showSearch ? <X size={16} /> : <Search size={17} strokeWidth={1.5} />}
    </button>
  );
  const detailDimension =
    archiveScope === 'self'
      ? SELF_DIMENSIONS.find((item) => item.id === selectedDimension)
      : PATTERN_DIMENSIONS.find((item) => item.id === selectedDimension);
  return (
    <section
      ref={libraryRef}
      className="avatar-library"
      data-navigation-level={compact ? 'detail' : undefined}
      aria-label={t('记忆库')}
    >
      {!compact && (
        <div className="avatar-library__tools">
          {!history && !showSearch && totalPendingCount > 0 && (
            <button
              type="button"
              className="avatar-library__pending"
              onClick={() => {
                resetFilters();
                setPendingOpen(true);
                setReviewingInbox(inboxProposals.length > 0);
                if (!inboxProposals.length && pending.length) {
                  setSelected(pending[0]);
                  setReviewQueueIds(pending.map((m) => m.id));
                }
              }}
            >
              {t('待确认')} · {totalPendingCount}
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          )}
          {toggle}
        </div>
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
                searchPosition.current = categoryPosition.current?.scrollTop ?? null;
                setSelectedDimension(null);
                setExpanded(false);
              }
            }}
          >
            <ChevronLeft size={16} aria-hidden="true" />
            {showingPending && t('认识自己', 'Know myself')}
          </button>
          <h2>{showingPending ? t('待确认') : t(detailDimension?.label ?? '')}</h2>
          {toggle}
        </div>
      )}
      {showSearch && (
        <div className="avatar-library__toolbar">
          <Search size={16} strokeWidth={1.6} aria-hidden="true" />
          <input
            type="search"
            autoFocus={expanded}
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
      {showSearch && tags.length > 0 && (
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
          <button
            type="button"
            onClick={() => {
              setExpanded(true);
              setQuery('');
              setSelectedTag(null);
              libraryRef.current?.querySelector<HTMLInputElement>('input[type="search"]')?.focus();
            }}
          >
            {t('清除筛选', 'Clear filters')}
          </button>
        </div>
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
          reviewCount={totalPendingCount}
          saving={saving}
          t={t}
          setSaving={setSaving}
          showToast={showToast}
          onRejectProposal={onRejectInboxProposal}
          onConfirmProposal={onConfirmInboxProposal}
        />
      )}
      {readings && !compact && !searching && (
        <AvatarReadingList
          rows={readings}
          onAsk={onAsk}
          onManage={(id) => setSelected(allMemories.find((m) => m.id === id) ?? null)}
          empty={t('还没有确认的认识。', 'No confirmed observations yet.')}
        />
      )}
      {!readings &&
        !compact &&
        !searching &&
        !history &&
        [
          { label: t('关于我'), description: t('关于我的内部维度'), items: SELF_DIMENSIONS },
          { label: t('我的认识'), description: t('我的认识的内部维度'), items: PATTERN_DIMENSIONS },
        ].map((group) => (
          <section className="avatar-library__group" key={group.label}>
            <h2>{group.label}</h2>
            <div
              className="avatar-library__dimension-grid avatar-library__directory"
              aria-label={group.description}
            >
              {group.items.map((item) => {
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
          </section>
        ))}
      {!readings && !showingPending && (
        <AvatarPortraitFeed
          stagedMemories={stagedMemories.slice(0, 1)}
          observingCandidates={!history && !isDetail && !searching ? observingCandidates : []}
          showPortrait={!isDetail && !searching && archiveScope !== 'changes'}
          t={t}
          onSelect={setSelected}
        />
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
                onInspect={() => {
                  setReviewQueueIds([
                    memory.id,
                    ...visibleCandidates.filter((row) => row.id !== memory.id).map((row) => row.id),
                  ]);
                  setSelected(memory);
                }}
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
            reviewCount={showingPending ? totalPendingCount : undefined}
            onDiscuss={
              onDiscussMemory && selected.status === 'confirmed' && selected.privacy.aiVisible
                ? () => {
                    setSelected(null);
                    onDiscussMemory(selected);
                  }
                : undefined
            }
            previousStatement={previousStatementFor(selected)}
            entries={entries}
            onSelectEntry={onSelectEntry}
            onClose={() => {
              if (showingPending && totalPendingCount === 1) setPendingOpen(false);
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
