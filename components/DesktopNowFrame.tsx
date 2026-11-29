import type { FC } from 'react';
import type { ActionItem, DiaryEntry, Language, Principle, Theme } from '../types';
import type { NowRoute } from '../features/now/types/now';
import { NowFlow } from '../features/now/nowLazyComponents';
import { AvatarWorkspace } from '../features/avatar/avatarWorkspaceLazy';
import type { AvatarLaunchContext } from '../types/avatar';
import { AppPageFrame } from './AppPageFrame';
import type { MobileMainTab } from '../features/mobile/types';
import type { ActionDraftContext } from '../types/future';

type DesktopNowFrameProps = {
  onSetPassword?: (password: string) => Promise<void>;
  onUnlockAvatar?: () => void;
  language: Language;
  nowRoute: NowRoute;
  onExit: () => void;
  onPersistRecord: (
    payload: Omit<DiaryEntry, 'id' | 'createdAt' | 'isLocked'>,
  ) => Promise<DiaryEntry>;
  onRelatedEntriesResolved: (entryId: string, relatedEntryIds: string[]) => void;
  onRecordComplete: () => void;
  onReviewSavedRecord?: (entry: DiaryEntry) => void;
  onOpenFutureAction?: (context: ActionDraftContext) => void;
  onRouteChange: (route: NowRoute) => void;
  pastEntries: DiaryEntry[];
  principles: Principle[];
  actions: ActionItem[];
  onActionResultRecorded: (actionId: string, resultEntryId: string) => Promise<void> | void;
  onUpdatePrinciple: (principle: Principle) => Promise<void> | void;
  theme: Theme;
  avatarLaunchContext?: AvatarLaunchContext;
  onSelectEntry?: (entryId: string) => void;
  onNavigate: (tab: MobileMainTab) => void;
  onNavigateIntent?: (tab: MobileMainTab) => void;
};

export const DesktopNowFrame: FC<DesktopNowFrameProps> = ({
  onSetPassword,
  onUnlockAvatar,
  language,
  nowRoute,
  onExit,
  onPersistRecord,
  onRelatedEntriesResolved,
  onRecordComplete,
  onReviewSavedRecord,
  onOpenFutureAction,
  onRouteChange,
  pastEntries,
  principles,
  actions,
  onActionResultRecorded,
  onUpdatePrinciple,
  theme,
  avatarLaunchContext,
  onSelectEntry,
  onNavigate,
  onNavigateIntent,
}) => {
  const Workspace = nowRoute === 'avatar-chat' || nowRoute === 'avatar-settings' ? AvatarWorkspace : NowFlow;
  return (
  <AppPageFrame
    variant={nowRoute === 'avatar-chat' ? 'avatar' : 'now'}
    activeTab={nowRoute === 'avatar-chat' ? 'avatar' : 'now'}
    language={language}
    onNavigate={onNavigate}
    onNavigateIntent={onNavigateIntent}
  >
    <Workspace
      onSetPassword={onSetPassword}
      onUnlockAvatar={onUnlockAvatar}
      onNavigateModule={onNavigate}
      route={nowRoute}
      theme={theme}
      language={language}
      pastEntries={pastEntries}
      principles={principles}
      actions={actions}
      onRouteChange={onRouteChange}
      onExit={onExit}
      onPersistRecord={onPersistRecord}
      onRelatedEntriesResolved={onRelatedEntriesResolved}
      onRecordComplete={onRecordComplete}
      onReviewSavedRecord={onReviewSavedRecord}
      onOpenFutureAction={onOpenFutureAction}
      onActionResultRecorded={onActionResultRecorded}
      onUpdatePrinciple={onUpdatePrinciple}
      avatarLaunchContext={avatarLaunchContext}
      onSelectEntry={onSelectEntry}
    />
  </AppPageFrame>
  );
};
