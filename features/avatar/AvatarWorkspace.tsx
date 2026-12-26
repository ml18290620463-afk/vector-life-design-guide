import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ActionItem, DiaryEntry, Language, Principle } from '../../types';
import type { AppNowRoutePath } from '../../lib/appPathRules';
import { useFuture } from '../../hooks/useFuture';
import { useAppStore } from '../../stores/appStore';
import { useToast } from '../now/hooks/useToast';
import { DEFAULT_AVATAR_CONTEXT, type AvatarLaunchContext } from './types';
import {
  AVATAR_MODEL_CHANGED_EVENT,
  isLocalAvatarOnly,
  probeHostedAvatarModel,
  type HostedModelStatus,
} from './api/avatarModel';
import { AvatarChatPage } from './avatarChatLazy';
import { AvatarUpgradeBoundary } from './components/AvatarUpgradeBoundary';
// The workspace itself is lazy. Keep its settings ready for the first tap,
// so hiding the chat never leaves an empty second loading boundary.
import { AvatarDataModelCenter } from './components/AvatarDataModelCenter';

interface AvatarWorkspaceProps {
  route: 'avatar-chat' | 'avatar-settings';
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
  language,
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
  const isUnlocked = useAppStore((s) => s.isUnlocked);
  const masterPassword = useAppStore((s) => s.masterPassword);
  const userId = useAppStore((s) => s.userId);
  const sessionKey = useMemo(
    () => Symbol(userId && isUnlocked && masterPassword ? 'private' : 'local'),
    [userId, isUnlocked, masterPassword],
  );
  // Keep an unlocked chat instance alive across settings navigation, without pre-mounting
  // chat on direct settings entry and destroying immediately on lock/password/account changes.
  const [mountedSessionKey, setMountedSessionKey] = useState<symbol | null>(() =>
    route === 'avatar-chat' ? sessionKey : null,
  );
  if (route === 'avatar-chat' && mountedSessionKey !== sessionKey) {
    setMountedSessionKey(sessionKey);
  } else if (
    route === 'avatar-settings' &&
    mountedSessionKey !== null &&
    (!isUnlocked || mountedSessionKey !== sessionKey)
  ) {
    setMountedSessionKey(null);
  }

  const chatSession = useRef<HTMLDivElement>(null);
  const settingsOpener = useRef<HTMLElement | null>(null);
  const [startWithModel, setStartWithModel] = useState(false);
  const openSettings = (model: boolean) => {
    settingsOpener.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setStartWithModel(model);
    onRouteChange('avatar-settings');
  };
  useLayoutEffect(() => {
    if (route !== 'avatar-chat' || !settingsOpener.current) return;
    const opener = settingsOpener.current;
    settingsOpener.current = null;
    // A touch activation may leave focus on the document. The local view can have no tabs.
    const session = chatSession.current;
    const target =
      opener instanceof HTMLButtonElement && session?.contains(opener)
        ? opener
        : (session?.querySelector<HTMLElement>('.avatar-gear') ??
          session?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]'));
    target?.focus({ preventScroll: true });
  }, [route]);

  const [hostedModelStatus, setHostedModelStatus] = useState<HostedModelStatus>(
    isLocalAvatarOnly() ? 'unconfigured' : 'unknown',
  );
  const modelCheck = useRef<AbortController | null>(null);
  const checkHostedModel = useCallback((retry = false) => {
    modelCheck.current?.abort();
    const controller = new AbortController();
    modelCheck.current = controller;
    setHostedModelStatus('unknown');
    void probeHostedAvatarModel(controller.signal).then((status) => {
      if (controller.signal.aborted) return;
      setHostedModelStatus(status);
      if (!retry) return;
      requestAnimationFrame(() => {
        if (controller.signal.aborted || document.activeElement !== document.body) return;
        const selector =
          status === 'available' ? '.avatar-chat-textarea' : '.avatar-local-records__cta';
        chatSession.current?.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
      });
    });
  }, []);
  useEffect(() => {
    if (isLocalAvatarOnly()) return;
    checkHostedModel();
    const handleModelChanged = () => checkHostedModel();
    window.addEventListener(AVATAR_MODEL_CHANGED_EVENT, handleModelChanged);
    return () => {
      modelCheck.current?.abort();
      window.removeEventListener(AVATAR_MODEL_CHANGED_EVENT, handleModelChanged);
    };
  }, [checkHostedModel]);

  const keepChatMounted = route === 'avatar-chat' || mountedSessionKey === sessionKey;
  const hideChat = route !== 'avatar-chat';
  return (
    <div className={`now-shell now-shell--light ${mobileShell ? 'now-flow--mobile-shell' : ''}`}>
      {keepChatMounted && (
        <div
          ref={chatSession}
          className="avatar-session"
          hidden={hideChat}
          aria-hidden={hideChat || undefined}
          inert={hideChat ? true : undefined}
        >
          <AvatarUpgradeBoundary
            language={language}
            onSetPassword={onSetPassword}
            onUnlock={onUnlockAvatar}
            onBack={() => onRouteChange('now')}
          >
            {/* The shared page boundary keeps the previous module visible while chat loads. */}
            <AvatarChatPage
              principles={principles}
              actions={actions}
              future={future}
              hostedModelStatus={hostedModelStatus}
              onRetryModelCheck={() => checkHostedModel(true)}
              onNavigateModule={onNavigateModule}
              pastEntries={pastEntries}
              mobileShell={mobileShell}
              onBack={() => onRouteChange('now')}
              onOpenSettings={() => openSettings(false)}
              onOpenModel={() => openSettings(true)}
              showToast={showToast}
              launchContext={avatarLaunchContext}
              onSelectEntry={onSelectEntry}
            />
          </AvatarUpgradeBoundary>
        </div>
      )}
      {route === 'avatar-settings' && (
        <AvatarDataModelCenter
          initialModelOpen={startWithModel}
          onBack={() => onRouteChange('avatar-chat')}
          onOpenDraft={() => onRouteChange('now')}
          showToast={showToast}
        />
      )}
      {toastMessage && <div className="now-toast">{toastMessage}</div>}
    </div>
  );
};
