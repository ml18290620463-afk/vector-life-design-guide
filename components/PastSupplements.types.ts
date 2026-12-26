import type { DiaryEntry, Language } from '../types';
export interface PastSupplementsProps {
  entry: DiaryEntry;
  language: Language;
  onAppend?: (
    entryId: string,
    content: string,
    supplementId: string,
    aiVisibility: 'private' | 'allowed',
  ) => Promise<void>;
  onChangeAIVisibility?: (entryId: string, aiVisibility: 'private' | 'allowed') => Promise<void>;
  draftPassword?: string | null;
  revealedId?: string;
  fullHistory?: boolean;
  hideTrigger?: boolean;
  openRequest?: number;
  visibilityOnly?: boolean;
  quote?: string;
  onDraftChange?: (present: boolean) => void;
  onReturn?: (id?: string) => void;
}
