import type { CognitiveObject } from '../types';
import type { AvatarOntologySnapshot } from '../../../services/avatarOntologyStore';
import type { AvatarReviewProposal } from '../../../services/avatarReviewInbox';
import { selfMemoryVoice } from '../../../services/avatarMemoryVoice';
import {
  archiveScope as archiveScopeForMemory,
  archiveTags,
  type archiveRevisions,
} from '../../../services/avatarOntologyArchive';
import {
  matchesPatternDimension,
  PATTERN_DIMENSIONS,
  selfCategoriesForMemory,
  type ArchiveScope,
  type MemoryDimension as Dimension,
  type SelfCategory,
  type PatternDimension,
} from './avatarMemoryDimensions';

// A directory search spans both confirmed domains. Pending items and revisions have separate indexes.
export function filterMemoryArchive({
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
}: {
  archiveScope: ArchiveScope;
  allMemories: CognitiveObject[];
  pending: CognitiveObject[];
  selectedDimension: Dimension | null;
  selectedTag: string | null;
  revisions: ReturnType<typeof archiveRevisions>;
  graph: AvatarOntologySnapshot;
  inboxProposals: AvatarReviewProposal[];
  showingPending: boolean;
  matchesQuery: (text: string) => boolean;
  searching: boolean;
}) {
  const history = archiveScope === 'changes' && !showingPending;
  const isDetail = selectedDimension !== null;
  const inCategory = (memory: CognitiveObject, dimension: Dimension) => {
    const scope = PATTERN_DIMENSIONS.some((item) => item.id === dimension) ? 'pattern' : 'self';
    return (
      archiveScopeForMemory(memory) === scope &&
      (scope === 'self'
        ? selfCategoriesForMemory(memory).includes(dimension as SelfCategory)
        : matchesPatternDimension(memory, dimension as PatternDimension))
    );
  };
  const confirmed = allMemories.filter((memory) => memory.status !== 'candidate');
  const pool = showingPending
    ? pending
    : selectedDimension
      ? confirmed.filter((memory) => inCategory(memory, selectedDimension))
      : confirmed;
  const tagCounts = new Map<string, number>();
  const ids = history
    ? new Set(revisions.flatMap((r) => [r.previousObjectId, r.currentObjectId]))
    : pool.map((m) => m.id);
  const tagsById = new Map<string, string[]>();
  for (const id of ids) {
    const labels = archiveTags(graph, id);
    tagsById.set(id, labels);
    for (const tag of labels) tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
  }
  const tags = [...tagCounts.keys()].sort(
    (a, b) => tagCounts.get(b)! - tagCounts.get(a)! || a.localeCompare(b),
  );
  const visible =
    history || (!showingPending && !isDetail && !searching)
      ? []
      : pool
          .filter((memory) => {
            const labels = tagsById.get(memory.id) ?? [];
            return (
              (!selectedTag || labels.includes(selectedTag)) &&
              matchesQuery([selfMemoryVoice(memory.statement), ...labels].join(' '))
            );
          })
          .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  const changes = revisions.filter((change) => {
    const labels = [change.previousObjectId, change.currentObjectId].flatMap(
      (id) => tagsById.get(id) ?? [],
    );
    return (
      (!selectedTag || labels.includes(selectedTag)) &&
      matchesQuery([change.before, change.after, ...labels].join(' '))
    );
  });
  const proposals =
    showingPending && !selectedTag
      ? inboxProposals.filter((item) => matchesQuery(selfMemoryVoice(item.statement)))
      : [];

  return { confirmed, inCategory, tags, pool, visible, changes, proposals };
}
