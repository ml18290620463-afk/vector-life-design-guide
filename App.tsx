import { useMotionPreference } from './hooks/useMotionPreference';
import React, { Suspense, useEffect, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { AppState, type DiaryEntry } from './types';
import { useReadableEntries } from './hooks/useReadableEntries';
import { useDiaryData } from './hooks/useDiaryData';
import { useAppBilling } from './hooks/useAppBilling';
import { useAppStore } from './stores/appStore';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppMotionConfig } from './components/AppMotionConfig';
import { AppOverlayLayer } from './components/AppOverlayLayer';
import { AppCommandPaletteLayer } from './components/AppCommandPaletteLayer';
import { AppEntryGateScreens } from './components/AppEntryGateScreens';
import { AppViewerScreen } from './components/AppViewerScreen';
import { AppMainModuleScreens } from './components/AppMainModuleScreens';
import { SpaceTimeBackground } from './components/appLazyComponents';
import { isMobileExperience, removeObsoletePreviewQuery } from './lib/previewMode';
import { getMobileMainTab } from './features/mobile/mobileRoutes';
import { useAppEntryRouting } from './hooks/useAppEntryRouting';
import { useAppMainNavigation } from './hooks/useAppMainNavigation';
import { useCommandPaletteToggle } from './hooks/useCommandPaletteToggle';
import { useDeviceIdentity } from './hooks/useDeviceIdentity';
import { useEntrySurfaceActions } from './hooks/useEntrySurfaceActions';
import { useAppBootEffects } from './hooks/useAppBootEffects';
import { useVaultAuthActions } from './hooks/useVaultAuthActions';
import { getHomePrinciples } from './lib/homePrinciples';
import { shouldShowGlobalBackground, shouldUseMobileShell } from './lib/appShellRules';
import { DEFAULT_AVATAR_CONTEXT } from './features/avatar/types';
import { DemoWorkspace } from './features/demo/DemoWorkspace';
import './styles/theme-v1.css';
import './styles/design-tokens.css';
import './styles/refinement.css';
import './styles/silk-palette.css';
import './styles/vector-silk-tokens.css';
import './styles/vector-silk-shell.css';
import './styles/app-global.css';
import './styles/experiences.css';

const prepareSemanticEngine = () => {
  void import('./services/semanticEmbeddingClient')
    .then(({ embedTextsLocally }) => embedTextsLocally(['准备本地语义检索']))
    .catch(() => undefined);
};

const RealApp: React.FC<{ onTryDemo: () => void }> = ({ onTryDemo }) => {
  const reducedMotion = useMotionPreference();
  useEffect(removeObsoletePreviewQuery, []);

  // Subscribe via `useShallow` so changes to unrelated store fields (e.g.
  // a child component flipping `selectedEntry`) do not trigger an App
  // re-render. Without this, the Zustand default reference-equality check
  // re-renders the entire tree on every `set()` call.
  const {
    appState,
    setAppState,
    language,
    setLanguage,
    theme,
    setTheme,
    currentUser,
    userId,
    masterPassword,
    isUnlocked,
    selectedEntry,
    setCurrentUser,
    setMasterPassword,
    setIsUnlocked,
    setSelectedEntry,
    avatarLaunchContext,
    setAvatarLaunchContext,
  } = useAppStore(
    useShallow((state) => ({
      appState: state.appState,
      setAppState: state.setAppState,
      language: state.language,
      setLanguage: state.setLanguage,
      theme: state.theme,
      setTheme: state.setTheme,
      currentUser: state.currentUser,
      userId: state.userId,
      masterPassword: state.masterPassword,
      isUnlocked: state.isUnlocked,
      selectedEntry: state.selectedEntry,
      setCurrentUser: state.setCurrentUser,
      setMasterPassword: state.setMasterPassword,
      setIsUnlocked: state.setIsUnlocked,
      setSelectedEntry: state.setSelectedEntry,
      avatarLaunchContext: state.avatarLaunchContext,
      setAvatarLaunchContext: state.setAvatarLaunchContext,
    })),
  );

  useAppBootEffects({ language, setCurrentUser });

  const { paletteOpen, setPaletteOpen } = useCommandPaletteToggle();

  // Data Layer Hook
  const {
    entries: storedEntries,
    principles,
    patternPrincipleLinks,
    addEntry,
    updateEntryRelatedIds,
    changeAIVisibility,
    appendSupplement,
    deleteEntry,
    deleteEntries,
    addPrinciple,
    deletePrinciple,
    addPatternPrincipleLink,
    updatePatternPrincipleLink,
    removePatternPrincipleLink,
    updatePrinciple,
    revisePrinciple,
    actions,
    addAction,
    updateAction,
    recordActionResult,
    wipeData,
    passwordHash,
    passwordSalt,
    savePasswordHash,
    savePasswordSalt,
    clearPasswordHash,
    guidingStars,
    saveGuidingStars,
    selectedStars,
    saveSelectedStars,
    loading,
    loadError,
  } = useDiaryData(userId, language);

  const {
    entries,
    error: entryReadError,
    unreadableEntries,
  } = useReadableEntries(storedEntries, isUnlocked, masterPassword);

  const { enterPendingOrPastMain, nowRoute, setNowRoute } = useAppEntryRouting({
    isUnlocked,
    loading,
    passwordHash,
    setAppState,
    setIsUnlocked,
  });
  const {
    handleExitNow,
    handleMainModuleNavigate,
    handleMobileTabChange,
    handleNowRecordComplete,
    handleNowRouteChange,
    handleOpenArchive,
    handleOpenNow,
    preloadMainModule,
  } = useAppMainNavigation({ setAppState, setNowRoute });

  // Stagger background loading so it does not compete with the initial render.
  useEffect(() => {
    const connection = (
      navigator as Navigator & {
        connection?: { saveData?: boolean; effectiveType?: string };
      }
    ).connection;
    if (connection?.saveData || /(^|-)2g$/.test(connection?.effectiveType ?? '')) return;
    let cancelled = false;
    let timer: number;
    const tabs = ['past', 'now', 'future', 'avatar'] as const;
    const warm = async (index: number) => {
      if (cancelled || index >= tabs.length) return;
      try {
        await preloadMainModule(tabs[index]);
      } catch {
        /* Navigation retains its error boundary. */
      }
      if (!cancelled)
        timer = window.setTimeout(() => {
          void warm(index + 1);
        }, 500);
    };
    if (![AppState.PAST, AppState.FUTURE, AppState.NOW_AVATAR_CHAT].includes(appState)) return;
    timer = window.setTimeout(() => {
      void warm(0);
    }, 4000);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [appState, preloadMainModule]);

  useEffect(() => {
    if (![AppState.PAST, AppState.FUTURE, AppState.NOW_AVATAR_CHAT].includes(appState)) return;
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (connection?.saveData || /(^|-)2g$/.test(connection?.effectiveType ?? '')) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      const prepare = () => {
        if (cancelled) return;
        prepareSemanticEngine();
      };
      if ('requestIdleCallback' in window) window.requestIdleCallback(prepare, { timeout: 5000 });
      else prepare();
    }, 4500);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [appState]);

  // Phase 5 (5.1 + 5.2) — license + Stripe Checkout composite hook.
  const billing = useAppBilling();

  const { ensureIdentity } = useDeviceIdentity(masterPassword);

  const {
    handleClearPassword,
    handleOnboardingComplete,
    handleRecoveryPasswordReset,
    handleReturningUserUnlock,
    handleSetPassword,
    handleStartFromCover,
    handleWipeData,
  } = useVaultAuthActions({
    clearPasswordHash,
    ensureIdentity,
    enterPendingOrPastMain,
    passwordHash,
    saveGuidingStars,
    savePasswordHash,
    savePasswordSalt,
    saveSelectedStars,
    setAppState,
    setIsUnlocked,
    setMasterPassword,
    wipeData,
  });

  const homePrinciples = getHomePrinciples(principles);

  const {
    handleBackToPast,
    handlePersistNowRecord,
    handleSelectEntry: selectStoredEntry,
  } = useEntrySurfaceActions({
    addEntry,
    handleMobileTabChange,
    setAppState,
    setSelectedEntry,
  });

  const handleSelectEntry = (entry: DiaryEntry) => {
    const stored = storedEntries.find((item) => item.id === entry.id);
    if (stored) selectStoredEntry(stored);
  };

  const mobileMainTab = getMobileMainTab(appState);
  const navigateMainModule = (tab: Parameters<typeof handleMainModuleNavigate>[0]) => {
    if (tab === 'avatar') { setAvatarLaunchContext(DEFAULT_AVATAR_CONTEXT); prepareSemanticEngine(); }
    handleMainModuleNavigate(tab);
  };
  const navigateMobileTabWithAvatarContext = (tab: Parameters<typeof handleMobileTabChange>[0]) => {
    if (tab === 'avatar') { setAvatarLaunchContext(DEFAULT_AVATAR_CONTEXT); prepareSemanticEngine(); }
    handleMobileTabChange(tab);
  };
  const changeNowRoute = (route: Parameters<typeof handleNowRouteChange>[0]) => {
    if (route === 'avatar-chat') { setAvatarLaunchContext({ mode: 'capture', source: 'now' }); prepareSemanticEngine(); }
    handleNowRouteChange(route);
  };
  const useMobileShell = shouldUseMobileShell(isMobileExperience(), mobileMainTab);
  const showGlobalBackground = shouldShowGlobalBackground(appState);


  if (loadError)
    return (
      <main className="min-h-screen grid place-content-center gap-4 p-6" role="alert">
        <h1>{!window.crypto?.subtle ? '请通过安全连接打开资料库' : '暂时无法打开资料库'}</h1>
        <p>
          {!window.crypto?.subtle
            ? '当前 HTTP 连接无法使用浏览器加密功能。请使用 HTTPS 地址；反复刷新无法解决此问题。'
            : loadError.startsWith('DECRYPTION_FAILED')
              ? '加密资料未能解锁，可能是密码不匹配或加密内容异常。请保留当前浏览器数据，以便进一步检查。'
              : loadError}
        </p>
        <p>请勿清除浏览器的网站数据，以免丢失本机记录。</p>
        <button type="button" onClick={() => window.location.reload()}>
          重新加载
        </button>
      </main>
    );

  return (
    <ErrorBoundary>
      <AppMotionConfig>
        <div
          className={`vector-app-shell min-h-screen font-sans relative ${
            theme === 'light' ? 'vector-app-shell--light' : ''
          }`}
        >
          {showGlobalBackground && !reducedMotion && (
            <Suspense fallback={null}>
              <SpaceTimeBackground theme={theme} />
            </Suspense>
          )}

          <AppCommandPaletteLayer
            open={paletteOpen}
            onOpenChange={setPaletteOpen}
            theme={theme}
            language={language}
            appState={appState}
            entries={entries}
            onNavigateMainModule={handleMainModuleNavigate}
            onReplayIntro={() => setAppState(AppState.COVER)}
            onSelectEntry={handleSelectEntry}
            onSetTheme={setTheme}
            onSetLanguage={setLanguage}
            onLockVault={passwordHash ? () => setIsUnlocked(false) : undefined}
            onWipeData={passwordHash ? handleWipeData : undefined}
          />

          {entryReadError && (
            <aside
              className="fixed z-50 top-3 inset-x-3 mx-auto max-w-2xl rounded-lg border border-amber-400/50 bg-amber-50 px-4 py-3 text-amber-950 shadow-lg"
              role="status"
            >
              <p>{entryReadError}</p>
              <p className="mt-1 text-sm">
                不可读取记录：{unreadableEntries.map((entry) => entry.id).join('、')}
              </p>
            </aside>
          )}

          <AppEntryGateScreens
            appState={appState}
            homePrinciples={homePrinciples}
            language={language}
            loading={loading}
            onCancelToCover={() => setAppState(AppState.COVER)}
            onMigrate={undefined}
            onOnboardingComplete={handleOnboardingComplete}
            onRecoveryPasswordReset={handleRecoveryPasswordReset}
            onReturningUserUnlock={handleReturningUserUnlock}
            onSetLanguage={setLanguage}
            onStartFromCover={handleStartFromCover}
            onTryDemo={onTryDemo}
            passwordHash={passwordHash}
            passwordSalt={passwordSalt}
            theme={theme}
          />

          <AppViewerScreen
            active={appState === AppState.VIEWER}
            currentUser={currentUser}
            entry={selectedEntry}
            language={language}
            masterPassword={masterPassword}
            onBack={handleBackToPast}
            onDeleteEntry={deleteEntry}
            onGoHome={() => setAppState(AppState.COVER)}
            theme={theme}
          />

          <AppMainModuleScreens
            onSetPassword={handleSetPassword}
            onUnlockAvatar={() => setAppState(AppState.LOGIN)}
            draftPassword={masterPassword}
            addPrinciple={addPrinciple}
            appState={appState}
            deletePrinciple={deletePrinciple}
            deleteEntries={deleteEntries}
            entries={entries}
            language={language}
            mobileMainTab={mobileMainTab}
            nowRoute={nowRoute}
            onExitNow={handleExitNow}
            onMainModuleNavigate={navigateMainModule}
            onMainModuleIntent={preloadMainModule}
            onMobileTabChange={navigateMobileTabWithAvatarContext}
            onNowRecordComplete={handleNowRecordComplete}
            onNowRouteChange={changeNowRoute}
            onPersistNowRecord={handlePersistNowRecord}
            onChangeAIVisibility={changeAIVisibility}
            onAppendSupplement={(entryId, content, supplementId, aiVisibility) =>
              appendSupplement(entryId, content, supplementId, masterPassword, aiVisibility)
            }
            onRelatedEntriesResolved={updateEntryRelatedIds}
            actions={actions}
            onAddAction={addAction}
            onUpdateAction={updateAction}
            onActionResultRecorded={recordActionResult}
            patternPrincipleLinks={patternPrincipleLinks}
            onAddPatternPrincipleLink={addPatternPrincipleLink}
            onUpdatePatternPrincipleLink={updatePatternPrincipleLink}
            onRemovePatternPrincipleLink={removePatternPrincipleLink}
            onSelectEntry={handleSelectEntry}
            principles={principles}
            guidingStars={selectedStars}
            theme={theme}
            updatePrinciple={updatePrinciple}
            revisePrinciple={revisePrinciple}
            useMobileShell={useMobileShell}
            avatarLaunchContext={avatarLaunchContext ?? DEFAULT_AVATAR_CONTEXT}
          />

          <AppOverlayLayer
            billingCheckoutReturn={billing.checkoutReturn}
            language={language}
            onClosePricing={() => billing.setShowPricing(false)}
            pricingInstallId={billing.license.installId}
            pricingOpen={billing.showPricing}
            theme={theme}
          />
        </div>
      </AppMotionConfig>
    </ErrorBoundary>
  );
};

const App: React.FC = () => {
  const [demoActive, setDemoActive] = useState(false);
  const language = useAppStore((state) => state.language);
  return demoActive
    ? <DemoWorkspace language={language} onExit={() => setDemoActive(false)} />
    : <RealApp onTryDemo={() => setDemoActive(true)} />;
};

export default App;
