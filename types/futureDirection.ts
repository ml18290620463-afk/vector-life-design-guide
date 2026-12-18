export type DirectionStatus = 'active' | 'paused' | 'completed' | 'abandoned';
export type BlockerType = 'energy' | 'emotion' | 'method' | 'external';

export interface Direction {
  id: string;
  title: string;
  why?: string;
  aiConsentAt?: number;
  sourcePrincipleId?: string;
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
  completion?: { stepUpdatedAt: number; effect?: string };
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

export type ProgressNote = Pick<
  FutureEvent,
  'id' | 'createdAt' | 'kind' | 'content' | 'blockerType'
> & {
  /** User explicitly marked this progress note as a proven working method / insight. */
  effective?: boolean;
};

export interface Progress {
  id: string;
  title: string;
  directionIds: string[];
  /** Direct references only, independent of directions and AI consent. */
  principleIds?: string[];
  aiVisibility: Direction['aiVisibility'];
  aiConsentAt?: number;
  createdAt: number;
  updatedAt: number;
  endedAt?: number;
  /** Local-only title changes from the previous step model. */
  legacyTitles?: Pick<FutureEvent, 'id' | 'createdAt' | 'previousStep' | 'nextStep'>[];
  /** Newest first, including insertion order for equal timestamps. */
  notes: ProgressNote[];
}

export interface DirectionState {
  progress?: Progress[];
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
