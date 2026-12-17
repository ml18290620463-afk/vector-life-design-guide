import { useAvatarLanguage } from '../../../hooks/useSharedLanguage';
import { AIVisibleIcon, PrivateVisibilityIcon } from '../../../components/PrivateVisibilityIcon';
import type { DiaryEntry } from '../../../types';
import { selfMemoryVoice } from '../../../services/avatarMemoryVoice';
import React, { useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import type { CognitiveObject } from '../types';
import type { AvatarOntologySnapshot } from '../../../services/avatarOntologyStore';
import {
  archiveScope as archiveScopeForMemory,
  archiveTags,
  archiveRevisions,
  reviewArchiveCognition,
  reviewArchiveBatch,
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
  matchesPatternDimension,
  selfCategoriesForMemory,
  type ArchiveScope,
  type MemoryDimension as Dimension,
  type PatternDimension,
  type SelfCategory,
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
  modelReady = true,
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
  modelReady?: boolean;
  onRevise: (memory: CognitiveObject, statement: string) => Promise<void>;
  onSelectEntry?: (entryId: string) => void;
}) {
  const { language, t } = useAvatarLanguage();
  const [reviewQueueIds, setReviewQueueIds] = useState<string[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [converted, setConverted] = useState<string[]>([]);
  const [archiveScope, setArchiveScope] = useState<ArchiveScope>('self');
  const [selectedDimension, setSelectedDimension] = useState<Dimension | null>(null);
  const [query, setQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [pendingOpen, setPendingOpen] = useState(false);
  const [batchAllowAI, setBatchAllowAI] = useState(false);
  const [selected, setSelected] = useState<CognitiveObject | null>(null);
  const allMemories = graph.objects.filter(
    (memory) =>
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
      const category = library.querySelector<HTMLButtonElement>(`[data-dimension="${position.id}"]`);
      // A query entered in a category continues across the library on return.
      library.scrollTop = category ? position.scrollTop : 0;
      (category ?? library.querySelector<HTMLInputElement>('input[type="search"]'))?.focus({
        preventScroll: true,
      });
      categoryPosition.current = null;
    }
  }, [isDetail]);
  const searching = query.trim().length > 0 || selectedTag !== null;
  const tagCounts = new Map<string, number>();
  for (const memory of allMemories) {
    for (const tag of archiveTags(graph, memory.id)) {
      tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }
  }
  const tags = [...tagCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([tag]) => tag);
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
  const visible = allMemories
    .filter((memory) => {
      if (
        !matchesQuery(
          `${selfMemoryVoice(memory.statement)} ${archiveTags(graph, memory.id).join(' ')}`,
        )
      )
        return false;
      if (selectedTag && !archiveTags(graph, memory.id).includes(selectedTag)) return false;
      if (showingPending) return pending.some((item) => item.id === memory.id);
      if (memory.status === 'candidate') return false;
      if (searching && !isDetail) return true;
      if (archiveScopeForMemory(memory) !== archiveScope) return false;
      if (archiveScope === 'self')
        return selectedDimension
          ? selfCategoriesForMemory(memory).includes(selectedDimension as SelfCategory)
          : searching;
      if (archiveScope === 'pattern')
        return selectedDimension
          ? matchesPatternDimension(memory, selectedDimension as PatternDimension)
          : searching;
      return false;
    })
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  const changeScope = (scope: ArchiveScope) => {
    categoryPosition.current = null;
    setArchiveScope(scope);
    setSelectedDimension(null);
    setPendingOpen(false);
  };
  const openDimension = (dimension: Dimension) => {
    categoryPosition.current = { id: dimension, scrollTop: libraryRef.current?.scrollTop ?? 0 };
    setSelectedDimension(dimension);
    setPendingOpen(false);
    setSelectedTag(null);
    setQuery('');
  };
  const changes = archiveRevisions(graph).filter(
    (change) =>
      matchesQuery(`${change.before} ${change.after}`) &&
      (!selectedTag ||
        [change.before, change.after].some((statement) =>
          allMemories.some(
            (memory) =>
              memory.statement === statement && archiveTags(graph, memory.id).includes(selectedTag),
          ),
        )),
  );
  const visibleCandidates = showingPending
    ? visible.filter((memory) => memory.status === 'candidate')
    : [];
  const showMemoryList = (showingPending && visible.length > 0) || isDetail || searching;
  const batchableCandidates = visibleCandidates.filter((memory) => !memory.pendingRevision);
  const previousStatementFor = (memory: CognitiveObject) => {
    if (!memory.pendingRevision) return null;
    const prev = graph.objects.find((item) => item.id === memory.pendingRevision!.previousObjectId);
    return prev ? selfMemoryVoice(prev.statement) : null;
  };
  const reviewAll = async (action: 'confirm' | 'ignore') => {
    const targets = batchableCandidates;
    if (saving || !targets.length) return;
    setSaving(true);
    try {
      await reviewArchiveBatch(graph, targets, action, action === 'confirm' ? batchAllowAI : false);
      const reviewedIds = new Set(targets.map((item) => item.id));
      setConverted((ids) => [...ids, ...reviewedIds]);
      setSelected(null);
      setReviewQueueIds(null);
      if (pending.every((item) => reviewedIds.has(item.id))) setPendingOpen(false);
      onRefresh();
      showToast(action === 'confirm' ? t('记忆已更新') : t('已忽略'));
    } catch {
      showToast(t('保存失败，请重试', 'Save failed. Please try again.'));
    } finally {
      setSaving(false);
    }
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
      {!showingPending && (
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
      <div className="avatar-library__toolbar">
        <Search size={16} strokeWidth={1.6} aria-hidden="true" />
        <input
          type="search"
          aria-label={t('搜索记忆')}
          placeholder={
            isDetail
              ? t('在当前分类中搜索', 'Search this category')
              : t('搜索整个记忆库', 'Search all memories')
          }
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Escape' || event.nativeEvent.isComposing) return;
            event.preventDefault();
            if (query) setQuery('');
            else if (selectedTag) setSelectedTag(null);
            else if (isDetail) setSelectedDimension(null);
          }}
        />
      </div>
      {!allMemories.length && !totalPendingCount &&
        archiveScope !== 'changes' &&
        !showingPending &&
        !isDetail &&
        !searching && (
          <p id="avatar-library-limit" className="avatar-library__limit">
            {modelReady
              ? t(
                  '在对话中选择「整理本段记忆」，确认后才会保存。',
                  'After chatting, choose “Organize this chat” in Chat. Memories appear here once you confirm them.',
                )
              : t(
                  '连接模型后可从对话中提炼记忆，确认后才会保存。',
                  'Connect a model to extract memories from chat. Only confirmed memories are saved.',
                )}
          </p>
        )}
      {totalPendingCount > 0 && (
        <button
          type="button"
          className="avatar-library__pending"
          aria-pressed={showingPending}
          onClick={() => {
            setPendingOpen(!showingPending);
            setSelectedDimension(null);
          }}
        >
          {showingPending ? t('返回记忆库') : `${t('待确认')} · ${totalPendingCount}`}
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      )}
      {showingPending && inboxProposals.length > 0 && (
        <AvatarInboxProposals
          graph={graph}
          proposals={inboxProposals}
          saving={saving}
          t={t}
          setSaving={setSaving}
          showToast={showToast}
          onRejectProposal={onRejectInboxProposal}
          onConfirmProposal={onConfirmInboxProposal}
        />
      )}
      {showingPending && visibleCandidates.length > 0 && (
        <div className="avatar-library__candidate-actions">
          <label className="avatar-inbox-proposals__visibility">
            <input
              type="checkbox"
              checked={batchAllowAI}
              disabled={saving || batchableCandidates.length === 0}
              onChange={(event) => setBatchAllowAI(event.target.checked)}
            />
            <span>{t('允许 AI 可见', 'Allow AI access')}</span>
          </label>
          <button
            type="button"
            disabled={saving || batchableCandidates.length === 0}
            onClick={() => void reviewAll('ignore')}
          >
            {t('全部忽略', 'Ignore all')} ({batchableCandidates.length})
          </button>
          <button
            type="button"
            disabled={saving || batchableCandidates.length === 0}
            onClick={() => void reviewAll('confirm')}
          >
            {t('一键确认', 'Confirm all')} ({batchableCandidates.length})
          </button>
          <button
            type="button"
            disabled={saving || visibleCandidates.length === 0}
            onClick={() => {
              setReviewQueueIds(visibleCandidates.map((item) => item.id));
              setSelected(visibleCandidates[0] ?? null);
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
          observingCandidates={isDetail || searching ? [] : observingCandidates}
          showPortrait={!isDetail && !searching && archiveScope !== 'changes'}
          t={t}
          onSelect={setSelected}
          onDiscussMemory={onDiscussMemory}
        />
      )}
      {tags.length > 0 && (
        <AvatarMemoryTags tags={tags} selectedTag={selectedTag} onSelect={setSelectedTag} />
      )}
      {!showingPending && !isDetail && !searching && archiveScope !== 'changes' && (
        <div
          className="avatar-library__dimension-grid avatar-library__directory"
          aria-label={archiveScope === 'self' ? t('关于我的内部维度') : t('我的认识的内部维度')}
        >
          {(archiveScope === 'self' ? SELF_DIMENSIONS : PATTERN_DIMENSIONS).map((item) => {
            const matches = allMemories.filter(
              (memory) =>
                memory.status !== 'candidate' &&
                archiveScopeForMemory(memory) === archiveScope &&
                (archiveScope === 'self'
                  ? selfCategoriesForMemory(memory).includes(item.id as SelfCategory)
                  : matchesPatternDimension(memory, item.id as PatternDimension)),
            );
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
          changes={changes}
          graph={graph}
          entries={entries}
          language={language}
          t={t}
          onSelectEntry={onSelectEntry}
        />
      )}
      {showMemoryList && (
        <div className="avatar-library__detail-heading">
          {!showingPending && (
            <button
              type="button"
              ref={categoryBack}
              className="avatar-library__back"
              onClick={() => {
                if (isDetail) {
                  setSelectedDimension(null);
                  return;
                }
                setQuery('');
                setSelectedTag(null);
              }}
            >
              <ChevronLeft size={17} aria-hidden="true" />
              {t('返回')}
            </button>
          )}
          <h2>
            {showingPending
              ? t('待确认')
              : searching && !isDetail
                ? t('搜索结果')
                : t(detailDimension?.label ?? '')}
          </h2>
        </div>
      )}
      {showMemoryList && (
        <div
          className="avatar-library__memories"
          aria-label={showingPending ? t('待确认记忆') : t('已确认记忆')}
        >
          {isDetail && detailDimension && !showingPending && !searching && (
            <p className="avatar-library__limit">{t(detailDimension.description)}</p>
          )}
          {visible.length === 0 && archiveScope !== 'changes' && (
            <p className="avatar-library__empty">
              {query
                ? t('没有匹配的记忆')
                : archiveScope === 'pattern' && !showingPending
                  ? t('暂无已确认模式')
                  : t('暂无已确认记忆')}
            </p>
          )}
          {visible.map((memory) =>
            memory.status === 'candidate' ? (
              <AvatarMemoryCandidateCard
                key={memory.id}
                memory={memory}
                previousStatement={previousStatementFor(memory)}
                saving={saving}
                hideActions={selected !== null}
                t={t}
                onInspect={() => setSelected(memory)}
                onReject={() => void saveMemory(memory, memory.statement, 'rejected', false)}
                onConfirm={(aiVisible) =>
                  void saveMemory(
                    memory,
                    memory.statement,
                    'confirmed',
                    aiVisible,
                    memory.pendingRevision,
                  )
                }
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
                  <small className="avatar-library__privacy">
                    {memory.privacy.aiVisible ? (
                      <AIVisibleIcon label={t('AI 可见', 'Visible to AI')} />
                    ) : (
                      <><PrivateVisibilityIcon />{t('仅自己可见')}</>
                    )}
                  </small>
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
      {selected && (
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
