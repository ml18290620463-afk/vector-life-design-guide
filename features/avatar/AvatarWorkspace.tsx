import React, { Suspense } from 'react';
import type { ActionItem, DiaryEntry, Language, Principle, Theme } from '../../types';
import type { AppNowRoutePath } from '../../lib/appPathRules';
import { useFuture } from '../../hooks/useFuture';
import { useToast } from '../now/hooks/useToast';
import { DEFAULT_AVATAR_CONTEXT, type AvatarLaunchContext } from './types';
import { AvatarChatPage } from './avatarChatLazy';
import { AvatarUpgradeBoundary } from './components/AvatarUpgradeBoundary';

const AvatarDataModelCenter = React.lazy(() => import('./components/AvatarDataModelCenter').then((module) => ({ default: module.AvatarDataModelCenter })));

interface AvatarWorkspaceProps {
  route: 'avatar-chat' | 'avatar-settings';
  theme: Theme;
  language: Language;
  mobileShell?: boolean;
  onRouteChange: (route: AppNowRoutePath) => void;
  onSetPassword?: (password: string) => Promise<void>;
  onUnlockAvatar?: () => void;
  pastEntries?: DiaryEntry[];
  actions?: ActionItem[];
  principles?: Principle[];
  avatarLaunchContext?: AvatarLaunchContext;
  onSelectEntry?: (id: string) => void;
  onNavigateModule?: (module: 'past' | 'now' | 'future') => void;
}

export const AvatarWorkspace: React.FC<AvatarWorkspaceProps> = ({
  route,
  onSetPassword,
  onUnlockAvatar,
  theme,
  language: _language,
  mobileShell = false,
  onRouteChange,
  pastEntries = [],
  principles = [],
  actions = [],
  avatarLaunchContext = DEFAULT_AVATAR_CONTEXT,
  onSelectEntry,
  onNavigateModule,
}) => {
  const { toastMessage, showToast } = useToast();
  const { state: future } = useFuture();
  const isLight = theme === 'light';
  return (
    <div
      className={`now-shell ${isLight ? 'now-shell--light' : ''} ${
        mobileShell ? 'now-flow--mobile-shell' : ''
      }`}
    >
      {route === 'avatar-chat' && (
        <AvatarUpgradeBoundary
          language={_language}
          onSetPassword={onSetPassword}
          onUnlock={onUnlockAvatar}
          onBack={() => onRouteChange('now')}
        >
          <Suspense
            fallback={<div className="now-shell" aria-busy="true" aria-label="正在打开分身" />}
          >
            <AvatarChatPage
              principles={principles}
              actions={actions}
              future={future}
              onNavigateModule={onNavigateModule}
              pastEntries={pastEntries}
              mobileShell={mobileShell}
              onBack={() => onRouteChange('now')}
              onOpenSettings={() => onRouteChange('avatar-settings')}
              showToast={showToast}
              launchContext={avatarLaunchContext}
              onSelectEntry={onSelectEntry}
            />
          </Suspense>
        </AvatarUpgradeBoundary>
      )}
      {route === 'avatar-settings' && (
        <Suspense fallback={<div className="now-shell" aria-busy="true" />}><AvatarDataModelCenter
          onBack={() => onRouteChange('avatar-chat')}
          onOpenDraft={() => onRouteChange('now')}
          showToast={showToast}
        /></Suspense>
      )}
      {toastMessage && <div className="now-toast">{toastMessage}</div>}
    </div>
  );
};
