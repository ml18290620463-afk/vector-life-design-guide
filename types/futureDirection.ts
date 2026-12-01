export type DirectionStatus = 'active' | 'paused' | 'completed' | 'abandoned';
export type BlockerType = 'energy' | 'emotion' | 'method' | 'external';

export interface Direction {
  id: string;
  title: string;
  why?: string;
  aiConsentAt?: number;
  sourceEntryIds?: string[];
  status: DirectionStatus;
  currentStep: { text: string; updatedAt: number } | null;
  aiVisibility: 'allowed' | 'private';
  createdAt: number;
  updatedAt: number;
}

export interface FutureEvent {
  id: string;
  directionId: string;
  createdAt: number;
  kind: 'advance' | 'obstacle' | 'pivot';
  content: string;
  sourceEntryId?: string;
  sourceActionId?: string;
  blockerType?: BlockerType | null;
  legacyEvidence?: {
    status: 'completed' | 'partial' | 'not_completed' | 'cancelled';
    occurredOn: string;
    nextStep?: 'continue' | 'adjust' | 'pause' | 'end';
  };
  previousStep?: string | null;
  nextStep?: string | null;
  previousStatus?: DirectionStatus;
  nextStatus?: DirectionStatus;
}

export interface DirectionState {
  schemaVersion: 2;
  revision: number;
  directions: Direction[];
  events: FutureEvent[];
  archiveOrigins?: import('./future').LegacyFutureState['archiveOrigins'];
  /** Lossless legacy snapshots, local/backup only; never fed to AI. */
  legacyArchives?: {
    id: string;
    state: import('./future').LegacyFutureState;
    actions: import('./models').ActionItem[];
  }[];
}
