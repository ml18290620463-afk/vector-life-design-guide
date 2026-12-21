import { forgetPastProcessing } from './pastProcessingCache';
import type { DiaryEntry, Principle, PatternPrincipleLink } from '../types';
import { DiaryStorageKeys as K, removeDiaryMirror } from './diaryStorage';
import { FUTURE_DRAFT_KEY, supplementDraftKey } from './privateDraftKey';
import {
  normalizeFutureDrafts,
  type FutureDraftSnapshot,
  revisePrincipleDrafts,
} from './futureDraftRepository';
import { detachFutureSources } from './futureRepository';
import { vaultTransaction } from './vaultTransaction';
import { avatarOntologyTransaction } from './avatarOntologyTransaction';
import { withAvatarSession } from './avatarOntologySessionGuard';
import { AVATAR_ONTOLOGY_KEY } from './avatarOntologyKey';
import { deleteOntologySources } from './avatarOntologySourceDeletion';
import { generateSecureId } from './idGenerator';
import { storedArray } from './vaultLegacyRead';
import { cleanupDeletedEntryMedia, mediaIdsFromEntries } from './mediaBlobReferences';
import {
  DELETION_TOMBSTONES_KEY,
  hashDeletedId,
  mergeDeletionTombstones,
  readDeletionTombstones,
  type DeletionTombstone,
} from './deletionTombstone';

export const DELETION_JOURNAL = 'vector_source_deletion_journal_v1';
interface Deletion {
  id: string;
  ids: string[];
  retain: boolean;
}
let recovery: Promise<void> | undefined;

// A deleted successor must not make an older, once-authorized version readable
// again. Follow the original links in both directions, including forked imports.
function includeRelatedVersions(original: Principle[], touched: Set<string>) {
  if (!touched.size) return;
  const neighbours = new Map<string, string[]>();
  const connect = (a: string, b: string) => {
    const related = neighbours.get(a) ?? [];
    related.push(b);
    neighbours.set(a, related);
  };
  for (const p of original) {
    const previous = p.supersedesPrincipleId;
    if (!previous) continue;
    connect(p.id, previous);
    connect(previous, p.id);
  }
  for (const id of touched) for (const other of neighbours.get(id) ?? []) touched.add(other);
}
/** The graph and records commit together; the journal retries derived cache cleanup only. */
export function recoverSourceDeletion(): Promise<void> {
  if (recovery) return recovery;
  recovery = withAvatarSession(async (assertCurrent) => {
    const pending = await vaultTransaction(
      [DELETION_JOURNAL],
      (v) => (v[DELETION_JOURNAL] as Deletion[] | undefined) ?? [],
      true,
    );
    assertCurrent();
    if (!pending.length) return;
    for (const job of pending) {
      assertCurrent();
      if (!forgetPastProcessing(job.ids)) throw new Error('处理状态清理失败');
    }
    [K.entries, K.backup, K.principles, K.patternPrincipleLinks].forEach(removeDiaryMirror);
    const done = new Set(pending.map((job) => job.id));
    await vaultTransaction([DELETION_JOURNAL], (v) => {
      assertCurrent();
      v[DELETION_JOURNAL] = ((v[DELETION_JOURNAL] as Deletion[] | undefined) ?? []).filter(
        (job) => !done.has(job.id),
      );
    });
  }).finally(() => {
    recovery = undefined;
  });
  return recovery;
}

export async function deleteSourceEntries(
  ids: string[],
  retainDerived: boolean,
  retainProgress: boolean,
) {
  await recoverSourceDeletion();
  if (ids.length > 1) await (await import('./folderBackup')).beforeRisk();
  const deleted = new Set(ids);
  const drafts = Array.from(deleted, supplementDraftKey);
  const occurredAt = new Date().toISOString();
  const tombstones: DeletionTombstone[] = await Promise.all(
    ids.map(async (id) => ({
      entityIdHash: await hashDeletedId(id),
      entityKind: 'source_record',
      opType: 'deleted',
      occurredAt,
      schemaVersion: 1,
    })),
  );
  const removedMedia = await withAvatarSession((assertCurrent) =>
    avatarOntologyTransaction(
      [
        AVATAR_ONTOLOGY_KEY,
        K.entries,
        K.backup,
        K.principles,
        K.patternPrincipleLinks,
        K.future,
        K.actions,
        FUTURE_DRAFT_KEY,
        ...drafts,
        DELETION_JOURNAL,
        DELETION_TOMBSTONES_KEY,
      ],
      (v) => {
        v[DELETION_TOMBSTONES_KEY] = mergeDeletionTombstones(
          readDeletionTombstones(v[DELETION_TOMBSTONES_KEY]),
          tombstones,
        );
        for (const key of drafts) delete v[key];
        const affectedPatterns = new Set<string>();
        const removedPatterns = deleteOntologySources(v, ids, retainDerived, affectedPatterns);
        const removedPrinciples = new Set<string>();
        const original = storedArray<Principle>(v[K.principles], K.principles) ?? [];
        const touched = new Set<string>();
        const kept = original.flatMap((p) => {
          const entries = p.derivedFromEntryIds?.filter((id) => !deleted.has(id));
          const patterns = p.sourcePatternIds?.filter((id) => !removedPatterns.has(id));
          if (
            entries?.length !== p.derivedFromEntryIds?.length ||
            p.sourcePatternIds?.some((id) => affectedPatterns.has(id))
          )
            touched.add(p.id);
          if (
            !retainDerived &&
            (p.derivedFromEntryIds?.length ?? 0) + (p.sourcePatternIds?.length ?? 0) > 0 &&
            !entries?.length &&
            !patterns?.length
          ) {
            removedPrinciples.add(p.id);
            return [];
          }
          return [
            {
              ...p,
              derivedFromEntryIds: entries?.length ? entries : undefined,
              sourcePatternIds: patterns?.length ? patterns : undefined,
            },
          ];
        });
        includeRelatedVersions(original, touched);
        v[K.principles] = kept.map((p) =>
          p.aiVisibility === 'allowed' && touched.has(p.id)
            ? {
                ...p,
                aiVisibility: 'private',
                aiConsentAt: Math.max(Date.now(), (p.aiConsentAt ?? 0) + 1),
              }
            : p,
        );
        v[K.patternPrincipleLinks] = (
          storedArray<PatternPrincipleLink>(v[K.patternPrincipleLinks], K.patternPrincipleLinks) ??
          []
        ).filter(
          (link) =>
            !removedPatterns.has(link.patternId) && !removedPrinciples.has(link.principleId),
        );
        const entries = storedArray<DiaryEntry>(v[K.entries], K.entries) ?? [];
        const removedMedia = mediaIdsFromEntries(entries.filter((entry) => deleted.has(entry.id)));
        v[K.entries] = entries.filter((e) => !deleted.has(e.id));
        v[K.backup] = v[K.entries];
        const draftRow = v[FUTURE_DRAFT_KEY] as FutureDraftSnapshot | undefined;
        detachFutureSources(v, deleted, retainProgress, removedPrinciples);
        if (removedPrinciples.size) revisePrincipleDrafts(v, removedPrinciples);
        // One transaction, one draft revision. Reject delayed writes against deleted entries.
        if (draftRow) {
          const rows = normalizeFutureDrafts((v[FUTURE_DRAFT_KEY] as FutureDraftSnapshot).drafts);
          for (const id of deleted) delete rows['v2:reflection:entry:' + id];
          for (const [key, draft] of Object.entries(rows)) {
            if (key.startsWith('v2:reflection:') && deleted.has(draft.fields.sourceId))
              delete rows[key];
          }
          v[FUTURE_DRAFT_KEY] = { revision: draftRow.revision + 1, drafts: rows };
        }
        v[DELETION_JOURNAL] = [
          ...((v[DELETION_JOURNAL] as Deletion[] | undefined) ?? []),
          { id: generateSecureId('delete'), ids, retain: retainDerived },
        ];
        return removedMedia;
      },
      false,
      undefined,
      assertCurrent,
    ),
  );
  [K.entries, K.backup, K.principles, K.patternPrincipleLinks].forEach(removeDiaryMirror);
  try {
    await cleanupDeletedEntryMedia(removedMedia);
  } catch (error) {
    console.error('媒体清理失败，已保留媒体文件', error);
  }
  try {
    await recoverSourceDeletion();
  } catch {
    throw new Error('记录已删除，本地缓存清理待恢复。请重新打开页面后检查。');
  }
}
