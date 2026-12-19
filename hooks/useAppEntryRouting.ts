import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from '../types';
import { getMobileTabAppState, getMobileTabFromPath } from '../features/mobile/mobileRoutes';
import type { AppNowRoutePath } from '../lib/appPathRules';
import {
  type AppEntryRouteAction,
  getCurrentRestorablePathname,
  getLastMainRoute,
  getNowRouteFromPath,
  getPostUnlockRouteAction,
  getPreviewScreen,
  getPreviewScreenAction,
  rememberMainRoute,
} from '../lib/appEntryRoutes';
import { getAppPathname, replaceAppPath } from '../lib/previewMode';

type UseAppEntryRoutingOptions = {
  isUnlocked: boolean;
  loading: boolean;
  passwordHash: string | null;
  setAppState: (state: AppState) => void;
  setIsUnlocked: (isUnlocked: boolean) => void;
};

const getNowRouteAppState = (route: AppNowRoutePath): AppState => {
  if (route === 'tags') return AppState.NOW_TAGS;
  if (route === 'avatar-chat') return AppState.NOW_AVATAR_CHAT;
  return AppState.NOW;
};

export const useAppEntryRouting = ({
  isUnlocked,
  loading,
  passwordHash,
  setAppState,
  setIsUnlocked,
}: UseAppEntryRoutingOptions) => {
  const [nowRoute, setNowRoute] = useState<AppNowRoutePath>(() => getNowRouteFromPath() ?? 'now');
  const isUnlockedRef = useRef(isUnlocked);
  const initialRouteRestoredRef = useRef(false);
  const pendingPathAfterUnlockRef = useRef<string | null>(null);

  useEffect(() => {
    isUnlockedRef.current = isUnlocked;
  }, [isUnlocked]);

  const routeToEntryGate = useCallback(
    (requestedPath?: string | null) => {
      pendingPathAfterUnlockRef.current =
        requestedPath ?? getCurrentRestorablePathname() ?? getLastMainRoute();
      if (passwordHash) {
        isUnlockedRef.current = false;
        setIsUnlocked(false);
        setAppState(AppState.LOGIN);
        return;
      }

      // Preserve direct entry for vaults that have never had a password.
      isUnlockedRef.current = true;
      setIsUnlocked(true);
      const action = getPostUnlockRouteAction(pendingPathAfterUnlockRef.current ?? '/now');
      pendingPathAfterUnlockRef.current = null;
      if (action.kind === 'route') {
        if (action.nowRoute) setNowRoute(action.nowRoute);
        if (action.replacePath) {
          replaceAppPath(action.replacePath, action.replaceState ?? {});
          rememberMainRoute(action.replacePath);
        }
        action.states.forEach((state) => setAppState(state));
      }
    },
    [passwordHash, setAppState, setIsUnlocked],
  );

  const applyEntryRouteAction = useCallback(
    (action: AppEntryRouteAction) => {
      if (action.kind === 'entry-gate') {
        routeToEntryGate(action.requestedPath);
        return;
      }

      if (action.lock) {
        isUnlockedRef.current = false;
        setIsUnlocked(false);
      }
      if (action.nowRoute) setNowRoute(action.nowRoute);
      if (action.replacePath) {
        replaceAppPath(action.replacePath, action.replaceState ?? {});
        rememberMainRoute(action.replacePath);
      }
      action.states.forEach((state) => setAppState(state));
    },
    [routeToEntryGate, setAppState, setIsUnlocked],
  );

  const routeMainTabFromPath = useCallback(
    (tab: 'past' | 'now' | 'future' | 'avatar') => {
      if (!isUnlockedRef.current) {
        routeToEntryGate();
        return;
      }
      if (tab === 'past') {
        setNowRoute('now');
        rememberMainRoute('/past');
        setAppState(AppState.PAST);
        return;
      }
      if (tab === 'future') {
        setNowRoute('now');
        rememberMainRoute('/future');
        setAppState(getMobileTabAppState(tab));
        return;
      }
      if (tab === 'avatar') {
        setNowRoute('avatar-chat');
        rememberMainRoute('/avatar');
        setAppState(getMobileTabAppState(tab));
        return;
      }
      setNowRoute('now');
      rememberMainRoute('/now');
      setAppState(getMobileTabAppState(tab));
    },
    [routeToEntryGate, setAppState],
  );

  const routeNowPath = useCallback(
    (route: AppNowRoutePath) => {
      if (!isUnlockedRef.current) {
        routeToEntryGate();
        return;
      }
      setNowRoute(route);
      rememberMainRoute(
        route === 'avatar-chat' ? '/avatar' : route === 'tags' ? '/now/tags' : '/now',
      );
      setAppState(getNowRouteAppState(route));
    },
    [routeToEntryGate, setAppState],
  );

  const restoreCurrentOrStableRoute = useCallback(() => {
    const screen = getPreviewScreen();
    if (screen) {
      applyEntryRouteAction(getPreviewScreenAction(screen, { isUnlocked: isUnlockedRef.current }));
      return;
    }
    // The public root always opens the cover; entering resumes the saved module.
    if (getAppPathname() === '/') {
      setAppState(AppState.COVER);
      return;
    }

    const route = getNowRouteFromPath();
    if (route) {
      routeNowPath(route);
      return;
    }

    const mobileTab = getMobileTabFromPath();
    if (mobileTab) {
      routeMainTabFromPath(mobileTab);
      return;
    }

    const fallbackPath = getLastMainRoute();
    if (!isUnlockedRef.current) {
      routeToEntryGate(fallbackPath);
      return;
    }

    applyEntryRouteAction(getPostUnlockRouteAction(fallbackPath));
  }, [applyEntryRouteAction, routeMainTabFromPath, routeNowPath, routeToEntryGate, setAppState]);

  useEffect(() => {
    if (loading || initialRouteRestoredRef.current) return;
    // Vault creation changes passwordHash and therefore the routing callbacks.
    // Restore only on boot; rerunning here interrupts the recovery-key step.
    initialRouteRestoredRef.current = true;
    restoreCurrentOrStableRoute();
  }, [loading, restoreCurrentOrStableRoute]);

  useEffect(() => {
    if (loading) return;
    const onPopState = () => {
      restoreCurrentOrStableRoute();
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [loading, restoreCurrentOrStableRoute]);

  const enterPendingOrPastMain = useCallback(
    (overridePath?: string) => {
      // Another tab may have changed the last saved route while this one was locked.
      const target =
        overridePath ?? pendingPathAfterUnlockRef.current ?? getCurrentRestorablePathname();
      pendingPathAfterUnlockRef.current = null;
      applyEntryRouteAction(getPostUnlockRouteAction(target));
    },
    [applyEntryRouteAction],
  );

  return { enterPendingOrPastMain, nowRoute, setNowRoute };
};
