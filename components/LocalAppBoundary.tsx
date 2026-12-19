import { lazy, Suspense, useEffect, useLayoutEffect, useState } from 'react';
import { AppState } from '../types';
import { useAppStore } from '../stores/appStore';
import { endSpace, type SpaceSession } from '../services/spaceSession';
import { getLastMainRoute, getPreviewScreen } from '../lib/appEntryRoutes';
import { isMobileExperience, removeObsoletePreviewQuery, replaceAppPath } from '../lib/previewMode';
import { CoverScreen } from './CoverScreen';
import { SpaceOpening } from './SpaceOpening';
import { ErrorBoundary } from './ErrorBoundary';
import '../styles/vector-silk-tokens.css';

const SpaceGate = lazy(() => import('./PrivateSpaceGate'));
const App = lazy(() => import('../App'));
const Demo = lazy(() =>
  import('../features/demo/DemoWorkspace').then((m) => ({ default: m.DemoWorkspace })),
);

const initial = () =>
  location.pathname === '/' && !getPreviewScreen() ? ('cover' as const) : ('gate' as const);
type Surface = 'cover' | 'gate' | 'private' | 'demo';

export default function LocalAppBoundary() {
  const [surface, setSurface] = useState<Surface>(initial);
  const language = useAppStore((s) => s.language);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const [warning, setWarning] = useState(false);
  const home = () => {
    replaceAppPath('/');
    setSurface('cover');
  };
  const demo = () => setSurface('demo');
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
        setSurface(next.appState === AppState.COVER ? 'cover' : 'gate');
      }
    });
    return () => {
      unsub();
      window.removeEventListener('vector:lock-write-warning', warn);
    };
  }, [surface]);
  const enter = (session: SpaceSession, fresh: boolean) => {
    const preview = getPreviewScreen();
    if (preview === 'onboarding' || (location.pathname === '/' && !preview))
      replaceAppPath(fresh ? '/now' : (getLastMainRoute() ?? '/now'));
    useAppStore.setState({
      masterPassword: session.secret,
      isUnlocked: true,
      appState: AppState.LOGIN,
    });
    setWarning(false);
    setSurface('private');
  };
  return (
    <ErrorBoundary>
      <Suspense fallback={<SpaceOpening language={language} />}>
        {surface === 'private' ? (
          <App />
        ) : surface === 'demo' ? (
          <Demo
            language={language}
            onExit={home}
            onStartRecording={() => {
              replaceAppPath('/now');
              setSurface('gate');
            }}
          />
        ) : (
          <div className="vector-app-shell min-h-screen font-sans relative vector-app-shell--light">
            {surface === 'cover' ? (
              <CoverScreen
                language={language}
                onSetLanguage={setLanguage}
                onStart={() => setSurface('gate')}
                onTryDemo={demo}
              />
            ) : (
              <SpaceGate
                language={language}
                onSetLanguage={setLanguage}
                onHome={home}
                onDemo={demo}
                onEnter={enter}
                warning={warning}
              />
            )}
          </div>
        )}
      </Suspense>
    </ErrorBoundary>
  );
}
