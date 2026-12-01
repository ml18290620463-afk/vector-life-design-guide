







import type { ActionItem, DiaryEntry, Principle } from '../../../types';
import type { FutureState } from '../../../types/future';






import type { NowDraft, NowRoute, RecordPreviewPayload } from '../../now/types/now';
import type {
  AvatarLaunchContext,
} from '../types';




export interface AvatarChatPageProps {
  draft: NowDraft;
  setDraft: (updater: NowDraft | ((draft: NowDraft) => NowDraft)) => void;
  pastEntries: DiaryEntry[];
  principles?: Principle[];
  actions?: ActionItem[];
  future?: FutureState;
  onNavigateModule?: (module: 'past' | 'now' | 'future') => void;
  sending: boolean;
  mobileShell?: boolean;
  onBack: () => void;
  onRouteChange: (route: NowRoute) => void;
  onSend: (preview: RecordPreviewPayload, sessionId: string) => Promise<boolean>;
  showToast: (message: string) => void;
  launchContext?: AvatarLaunchContext;
  onSelectEntry?: (entryId: string) => void;
}
