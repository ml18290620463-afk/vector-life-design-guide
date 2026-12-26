import type { AvatarMigrationCheckpoint } from './avatarOntologyMigrationCheckpoint';
import type { AvatarOntologySnapshot } from './avatarOntologyStore';
import type { FutureDraft } from './futureDraftRepository';
import type { NowDraft } from '../features/now/types/now';
import type { DiaryEntry } from '../types';
import type { FutureState } from '../types/future';
import type { DeletionTombstone } from './deletionTombstone';
import type { MaterialReferenceSummary } from '../lib/materialPersistence';

export interface VaultBackup {
  type: 'vector-vault-backup';
  schemaVersion: 2 | 3;
  version: string;
  exportedAt: string;
  entryCount: number;
  entries: DiaryEntry[];
  mediaBlobs?: {
    version: 1;
    items: Record<string, { mimeType: string; size: number; base64: string }>;
  };
  vault: {
    data: Record<
      | 'entries'
      | 'principles'
      | 'links'
      | 'actions'
      | 'guidingStars'
      | 'containers'
      | 'materials'
      | 'selectedStars',
      unknown[]
    >;
    future: FutureState;
    draft?: NowDraft | null;
    futureDrafts?: Record<string, FutureDraft>;
    ontology?: AvatarOntologySnapshot;
    migrationCheckpoint?: AvatarMigrationCheckpoint;
    deletionTombstones?: DeletionTombstone[];
    caches: Record<string, unknown[]>;
  };
}
export interface VaultRecoveryDrill {
  /** In-memory guard for destructive confirmations, never exported in a backup. */
  checkedState: { vault: string; mediaIds?: string[] };
  mode: 'merge' | 'replace';
  canRestore: boolean;
  onlyDeletedItems: boolean;
  importedCount: number;
  totalAfter: number;
  conflicts: string[];
  resurrectionCount: number;
  dataCounts: Record<string, number>;
  materialReferences: MaterialReferenceSummary;
  externalReferenceLimitations: string;
}
