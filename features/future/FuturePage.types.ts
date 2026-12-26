import type { DiaryEntry, Principle } from '../../types';
import type { ActionDraftContext, PracticeReflectionContext } from '../../types/future';
import type { MobileMainTab } from '../mobile/types';

export interface FuturePageProps {
  language?: 'zh' | 'en';
  entries: DiaryEntry[];
  onSelectEntry: (entry: DiaryEntry) => void;
  onReturnPrinciple?: (id: string) => void;
  onNavigateModule?: (tab: MobileMainTab) => void;
  reflecting?: boolean;
  onReflectInPast?: (context: PracticeReflectionContext) => void;
  initialGoalId?: string;
  initialActionContext?: ActionDraftContext | null;
  onContextConsumed?: () => void;
  principles?: Principle[];
}
