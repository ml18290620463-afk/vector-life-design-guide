import { canAIReadEntry } from './aiEntryAccess';
import type { DiaryEntry } from '../types';
import type { CognitiveObject } from '../features/avatar/types';
import {
  confirmAvatarCognition,
  rejectAvatarCognition,
  readAvatarConfirmationPreview,
  getRevisionTrajectories,
  reviewAvatarPendingBatch,
  type AvatarOntologySnapshot,
} from './avatarOntologyStore';

/** Display categories belong to the object, never to a projected legacy ID. */
export const archiveScope = (object: CognitiveObject) =>
  object.domain === 'about_me' ? 'self' : 'pattern';

export function archiveTags(graph: AvatarOntologySnapshot, objectId: string): string[] {
  return [
    ...new Set(
      graph.edges.flatMap((edge) =>
        edge.type === 'SCOPED_IN' && edge.fromId === objectId ? [edge.tagLabel] : [],
      ),
    ),
  ];
}

/** Review the exact inbox snapshot currently displayed, after a fresh source check. */
export async function reviewArchiveBatch(
  graph: AvatarOntologySnapshot,
  objects: readonly CognitiveObject[],
  action: 'confirm' | 'ignore',
  aiVisible: boolean,
) {
  if (action === 'confirm' && objects.some((object) => object.pendingRevision)) {
    throw new Error('修订候选必须逐条对照确认，不能一键批量确认');
  }
  const preview = await readAvatarConfirmationPreview();
  if (
    preview.graph.revision !== graph.revision ||
    objects.some((object) => {
      const current = preview.graph.objects.find((item) => item.id === object.id);
      return !current || current.status !== 'candidate' || current.statement !== object.statement;
    })
  )
    throw new Error('认知资料已更新，请重新审核');
  return reviewAvatarPendingBatch(
    graph.revision,
    preview.token,
    objects.map((object) =>
      action === 'ignore'
        ? { objectId: object.id, action }
        : { objectId: object.id, action, aiVisible },
    ),
  );
}

// A later source restriction takes precedence over permission at extraction time.
export function visibleArchiveIds(graph: AvatarOntologySnapshot, entries: DiaryEntry[]) {
  const readable = new Set(
    entries.filter((entry) => canAIReadEntry(entry)).map((entry) => entry.id),
  );
  const visible = new Set(
    graph.objects
      .filter((o) => o.privacy.aiVisible && !o.privacy.traceabilityDegraded)
      .map((o) => o.id),
  );
  for (const edge of graph.edges) {
    if (edge.type !== 'EVIDENCED_BY') continue;
    if (
      (edge.sourceKind === 'now_entry' || edge.sourceKind === 'past_experience') &&
      !readable.has(edge.toId)
    )
      visible.delete(edge.fromId);
  }
  for (const item of graph.objects) {
    const target =
      item.pendingRevision?.previousObjectId ?? item.pendingReinforcement?.targetObjectId;
    if (target && !visible.has(target)) visible.delete(item.id);
  }
  return visible;
}

export function archiveRevisions(graph: AvatarOntologySnapshot, visible: ReadonlySet<string>) {
  return getRevisionTrajectories(graph)
    .filter((item) => visible.has(item.previousObject.id) && visible.has(item.currentObject.id))
    .map((item) => ({
      id: item.edgeId,
      previousObjectId: item.previousObject.id,
      currentObjectId: item.currentObject.id,
      before: item.previousObject.statement,
      after: item.currentObject.statement,
      at: Date.parse(item.confirmedAt),
    }))
    .sort((a, b) => b.at - a.at);
}

/** The graph shown when review began must still be current after the visibility dialog. */
export async function reviewArchiveCognition(
  graph: AvatarOntologySnapshot,
  object: CognitiveObject,
  status: 'confirmed' | 'rejected',
  aiVisible: boolean,
  confirmedRevision?: { previousObjectId: string; reason: string },
) {
  if (
    status === 'confirmed' &&
    object.pendingRevision &&
    (!confirmedRevision ||
      confirmedRevision.previousObjectId !== object.pendingRevision.previousObjectId ||
      confirmedRevision.reason !== object.pendingRevision.reason)
  ) {
    throw new Error('修订候选必须先对照旧说法后再确认更新');
  }
  const preview = await readAvatarConfirmationPreview();
  const current = preview.graph.objects.find((item) => item.id === object.id);
  if (
    preview.graph.revision !== graph.revision ||
    !current ||
    current.statement !== object.statement ||
    current.status !== object.status
  )
    throw new Error('认知资料已更新，请重新审核');
  if (status === 'rejected') return rejectAvatarCognition(graph.revision, object.id, preview.token);
  return confirmAvatarCognition(
    graph.revision,
    object.id,
    preview.token,
    confirmedRevision
      ? { previousObjectId: confirmedRevision.previousObjectId, reason: confirmedRevision.reason }
      : undefined,
    aiVisible,
  );
}
