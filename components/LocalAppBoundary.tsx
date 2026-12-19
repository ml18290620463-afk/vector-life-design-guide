import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { AppState } from '../types';
import { useAppStore } from '../stores/appStore';
import { endSpace, type SpaceSession } from '../services/spaceSession';
import { getLastMainRoute, getPreviewScreen } from '../lib/appEntryRoutes';
import {
  getAppPathname,
  isMobileExperience,
  removeObsoletePreviewQuery,
  replaceAppPath,
} from '../lib/previewMode';
import { CoverScreen } from './CoverScreen';
import { WorkspaceReady } from '../hooks/useWorkspaceReady';
import { preloadNowFlow } from '../features/now/nowLazyComponents';
import { SpaceOpening } from './SpaceOpening';
import { ErrorBoundary } from './ErrorBoundary';
import '../styles/vector-silk-tokens.css';

const SpaceGate = lazy(() => import('./PrivateSpaceGate'));
const App = lazy(() => import('../App'));
const Demo = lazy(() =>
  import('../features/demo/DemoWorkspace').then((m) => ({ default: m.DemoWorkspace })),
);

const initial = () =>
  getAppPathname() === '/' && !getPreviewScreen() ? ('cover' as const) : ('gate' as const);
type Surface = 'cover' | 'gate' | 'private' | 'demo';

export default function LocalAppBoundary() {
  const [surface, setSurface] = useState<Surface>(initial);
  const [opening, setOpening] = useState(false);
  const reveal = useCallback(() => setOpening(false), []);
  const [gateKey, setGateKey] = useState(0);
  const language = useAppStore((s) => s.language);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const [warning, setWarning] = useState(false);
  const home = () => {
    replaceAppPath('/');
    setSurface('cover');
  };
  useEffect(() => {
    removeObsoletePreviewQuery();
    const onPop = () => {
      if (surface !== 'private') setSurface(initial());
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [surface]);
  useLayoutEffect(() => {
    if (surface !== 'private') {
      const root = document.documentElement.classList;
      root.toggle('vector-force-mobile', isMobileExperience());
      root.toggle('vector-force-web', !isMobileExperience());
      return () => root.remove('vector-force-mobile', 'vector-force-web');
    }
    const warn = () => setWarning(true);
    window.addEventListener('vector:lock-write-warning', warn);
    const unsub = useAppStore.subscribe((next, previous) => {
      if (previous.isUnlocked && !next.isUnlocked) {
        endSpace();
        setOpening(false);
        setGateKey((key) => key + 1);
        setSurface(next.appState === AppState.COVER ? 'cover' : 'gate');
      }
    });
    return () => {
      unsub();
      window.removeEventListener('vector:lock-write-warning', warn);
    };
  }, [surface]);
  // A stalled load must not hold the credential form indefinitely.
  useEffect(() => {
    if (!opening) return;
    const timeout = window.setTimeout(reveal, 2500);
    return () => window.clearTimeout(timeout);
  }, [opening, reveal]);
  const enter = (session: SpaceSession, fresh: boolean) => {
    const preview = getPreviewScreen();
    if (preview === 'onboarding' || (getAppPathname() === '/' && !preview))
      replaceAppPath(fresh ? '/now' : (getLastMainRoute() ?? '/now'));
    useAppStore.setState({
      masterPassword: session.secret,
      isUnlocked: true,
      appState: AppState.LOGIN,
    });
    if (getAppPathname() === '/now' || preview === 'now') {
      setOpening(true);
      void preloadNowFlow().catch(() => undefined);
    }
    setWarning(false);
    setSurface('private');
  };
  return (
    <ErrorBoundary>
      <Suspense fallback={<SpaceOpening language={language} />}>
        {surface === 'private' && (
          <WorkspaceReady.Provider value={opening ? reveal : null}>
            <Suspense fallback={opening ? null : <SpaceOpening language={language} />}>
              <div
                inert={opening}
                style={
                  opening
                    ? { position: 'fixed', inset: 0, visibility: 'hidden' }
                    : { display: 'contents' }
                }
              >
                <App />
              </div>
            </Suspense>
          </WorkspaceReady.Provider>
        )}
        {surface === 'demo' ? (
          <Demo
            language={language}
            onExit={home}
            onStartRecording={() => {
              replaceAppPath('/now');
              setSurface('gate');
            }}
          />
        ) : (
          (surface !== 'private' || opening) && (
            <div
              inert={opening}
              aria-busy={opening}
              className="vector-app-shell min-h-screen font-sans relative vector-app-shell--light"
            >
              {surface === 'cover' ? (
                <CoverScreen
                  language={language}
                  onSetLanguage={setLanguage}
                  onStart={() => setSurface('gate')}
                />
              ) : (
                <SpaceGate
                  key={gateKey}
                  language={language}
                  onHome={home}
                  onDemo={() => setSurface('demo')}
                  onEnter={enter}
                  warning={warning}
                />
              )}
            </div>
          )
        )}
      </Suspense>
    </ErrorBoundary>
  );
}
