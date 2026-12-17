import type { FC } from 'react';
import type { ActionItem, DiaryEntry, Language, Principle, Theme } from '../types';
import type { AppNowRoutePath } from '../lib/appPathRules';
import { NowFlow } from '../features/now/nowLazyComponents';
import { AvatarWorkspace } from '../features/avatar/avatarWorkspaceLazy';
import type { AvatarLaunchContext } from '../types/avatar';
import { AppPageFrame } from './AppPageFrame';
import type { MobileMainTab } from '../features/mobile/types';

type DesktopNowFrameProps = {
  onSetPassword?: (password: string) => Promise<void>;
  onUnlockAvatar?: () => void;
  language: Language;
  nowRoute: AppNowRoutePath;
  onExit: () => void;
  onPersistRecord: (
    payload: Omit<DiaryEntry, 'id' | 'createdAt' | 'isLocked'>,
  ) => Promise<DiaryEntry>;
  onRecordComplete: () => void;
  onReviewSavedRecord?: (entry: DiaryEntry) => void;
  onRouteChange: (route: AppNowRoutePath) => void;
  pastEntries: DiaryEntry[];
  principles: Principle[];
  actions: ActionItem[];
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
  onRecordComplete,
  onReviewSavedRecord,
  onRouteChange,
  pastEntries,
  principles,
  actions,
  theme,
  avatarLaunchContext,
  onSelectEntry,
  onNavigate,
  onNavigateIntent,
}) => {
  return (
    <AppPageFrame
      variant={nowRoute.startsWith('avatar-') ? 'avatar' : 'now'}
      activeTab={nowRoute.startsWith('avatar-') ? 'avatar' : 'now'}
      language={language}
      onNavigate={onNavigate}
      onNavigateIntent={onNavigateIntent}
    >
      {nowRoute === 'avatar-chat' || nowRoute === 'avatar-settings' ? (
        <AvatarWorkspace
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
          avatarLaunchContext={avatarLaunchContext}
          onSelectEntry={onSelectEntry}
        />
      ) : (
        <NowFlow
          route={nowRoute}
          theme={theme}
          language={language}
          pastEntries={pastEntries}
          onRouteChange={onRouteChange}
          onExit={onExit}
          onPersistRecord={onPersistRecord}
          onRecordComplete={onRecordComplete}
          onReviewSavedRecord={onReviewSavedRecord}
        />
      )}
    </AppPageFrame>
  );
};
