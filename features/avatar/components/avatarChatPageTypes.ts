







import type { ActionItem, DiaryEntry, Principle } from '../../../types';
import type { FutureState } from '../../../types/future';






import type {
  AvatarLaunchContext,
} from '../types';




export interface AvatarChatPageProps {
  pastEntries: DiaryEntry[];
  principles?: Principle[];
  actions?: ActionItem[];
  future?: FutureState;
  hostedModelStatus?: import('../api/avatarModel').HostedModelStatus;
  onRetryModelCheck?: () => void;
  onNavigateModule?: (module: 'past' | 'now' | 'future') => void;
  mobileShell?: boolean;
  onBack: () => void;
  onOpenSettings: () => void;
  onOpenModel?: () => void;
  showToast: (message: string) => void;
  launchContext?: AvatarLaunchContext;
  onSelectEntry?: (entryId: string) => void;
}
