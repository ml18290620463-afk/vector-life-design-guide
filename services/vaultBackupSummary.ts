import type { AvatarOntologySnapshot } from './avatarOntologyStore';
import {
  summarizeMaterialReferences,
  type MaterialReferenceSummary,
} from '../lib/materialPersistence';
import type { DiaryEntry } from '../types';
import { progressView } from './futureProgress';
import type { FutureState } from '../types/future';

export interface VaultBackupContentSummary {
  entries: number;
  supplements: number;
  /** All material references found in the backup. */
  materials: number;
  portableMaterials: number;
  hasDraft: boolean;
  directions: number;
  progress: number;
  events: number;
  confirmedMemories: number;
  conversations: number;
  materialReferences: MaterialReferenceSummary;
}

type BackupLike = {
  mediaBlobs?: import('./vaultBackupTypes').VaultBackup['mediaBlobs'];
  entries: DiaryEntry[];
  vault: {
    data: { materials: unknown[]; actions: unknown[] };
    future: FutureState;
    draft?: unknown | null;
    futureDrafts?: Record<string, unknown>;
    ontology?: AvatarOntologySnapshot;
    caches: Record<string, unknown[]>;
  };
};

const hasDraftContent = (draft: unknown) => {
  if (!draft || typeof draft !== 'object') return false;
  const value = draft as {
    text?: unknown;
    materials?: unknown[];
    mood_tags?: unknown[];
    event_tags?: unknown[];
  };
  return Boolean(
    (typeof value.text === 'string' && value.text.trim()) ||
    value.materials?.length ||
    value.mood_tags?.length ||
    value.event_tags?.length,
  );
};

export const materialReferencesForBackup = (backup: BackupLike): MaterialReferenceSummary => {
  const references: Array<string | null | undefined> = [];
  let embeddedBlobs = 0;
  const addMaterial = (material: { url?: string; blobId?: string }) => {
    if (
      material.blobId &&
      backup.mediaBlobs &&
      Object.hasOwn(backup.mediaBlobs.items, material.blobId)
    )
      embeddedBlobs++;
    else references.push(material.url);
  };
  for (const entry of backup.entries) {
    if (entry.attachment) references.push(entry.attachment.data);
    for (const material of entry.nowMaterials ?? []) addMaterial(material);
  }
  const draft = backup.vault.draft as
    | { materials?: Array<{ url?: string; blobId?: string }> }
    | null
    | undefined;
  for (const material of draft?.materials ?? []) addMaterial(material);
  for (const row of backup.vault.data.materials) {
    if (!row || typeof row !== 'object') continue;
    const candidate = row as { data?: unknown; url?: unknown };
    references.push(
      typeof candidate.data === 'string'
        ? candidate.data
        : typeof candidate.url === 'string'
          ? candidate.url
          : undefined,
    );
  }
  const summary = summarizeMaterialReferences(references);
  summary.embedded += embeddedBlobs;
  return summary;
};

/** A user-facing inventory. Candidate memories deliberately do not count as retained understanding. */
export const summarizeVaultBackupContent = (backup: BackupLike): VaultBackupContentSummary => {
  const materialReferences = materialReferencesForBackup(backup);
  const confirmedMemories = (backup.vault.ontology?.objects ?? []).filter(
    (object) => object.status === 'confirmed' || object.status === 'retained_after_source_delete',
  ).length;
  return {
    entries: backup.entries.length,
    supplements: backup.entries.reduce(
      (total, entry) => total + (entry.supplements?.length ?? 0),
      0,
    ),
    materials:
      materialReferences.embedded +
      materialReferences.externalLink +
      materialReferences.unstableReference,
    portableMaterials: materialReferences.embedded,
    hasDraft:
      hasDraftContent(backup.vault.draft) ||
      Object.keys(backup.vault.futureDrafts ?? {}).length > 0,
    directions: backup.vault.future.directions.length,
    progress: progressView(backup.vault.future).items.length,
    events:
      backup.vault.future.events.length +
      (backup.vault.future.progress ?? []).reduce((count, item) => count + item.notes.length, 0),
    confirmedMemories,
    conversations: (backup.vault.ontology?.sessions ?? []).length,
    materialReferences,
  };
};
