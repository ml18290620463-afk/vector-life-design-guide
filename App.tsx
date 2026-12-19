import './components/archiveHistory.css';
import { useMotionDisabled, useMotionPreference } from './hooks/useMotionPreference';
import React, { Suspense, useEffect, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { AppState, type DiaryEntry } from './types';
import { useReadableEntries } from './hooks/useReadableEntries';
import { useDiaryData } from './hooks/useDiaryData';
import { useAppBilling } from './hooks/useAppBilling';
import { useAppStore } from './stores/appStore';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppOverlayLayer } from './components/AppOverlayLayer';
import { AppCommandPaletteLayer } from './components/AppCommandPaletteLayer';
import { AppEntryGateScreens } from './components/AppEntryGateScreens';
import { useWorkspaceReady } from './hooks/useWorkspaceReady';
import { SpaceOpening } from './components/SpaceOpening';
import { AppMainModuleScreens } from './components/AppMainModuleScreens';
import { SpaceTimeBackground } from './components/appLazyComponents';
import { removeObsoletePreviewQuery, replaceAppPath } from './lib/previewMode';
import { getMobileMainTab } from './features/mobile/mobileRoutes';
import { useAppEntryRouting } from './hooks/useAppEntryRouting';
import { useAppMainNavigation } from './hooks/useAppMainNavigation';
import { useCommandPaletteToggle } from './hooks/useCommandPaletteToggle';
import { useDeviceIdentity } from './hooks/useDeviceIdentity';
import { useEntrySurfaceActions } from './hooks/useEntrySurfaceActions';
import { useAppBootEffects } from './hooks/useAppBootEffects';
import { useVaultLock, VaultLockContext } from './hooks/useVaultLock';
import { useVaultAuthActions } from './hooks/useVaultAuthActions';
import { isWorkspaceState, shouldUseMobileShell } from './lib/appShellRules';
import { DEFAULT_AVATAR_CONTEXT } from './features/avatar/types';

import './styles/design-tokens.css';
import './styles/refinement.css';
import './styles/silk-palette.css';
import './styles/vector-silk-tokens.css';
import './styles/vector-silk-shell.css';
import './styles/app-global.css';
import './styles/experiences.css';

import { activeSpace } from './services/spaceSession';
const DemoWorkspace = React.lazy(() =>
  import('./features/demo/DemoWorkspace').then((m) => ({ default: m.DemoWorkspace })),
);
const SpaceEraseDialog = React.lazy(() => import('./components/SpaceEraseDialog'));
const RealApp: React.FC<{ onTryDemo: () => void }> = ({ onTryDemo }) => {
  const [eraseOpen, setEraseOpen] = useState(false);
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
    currentUser,
    userId,
    masterPassword,
    isUnlocked,
    setCurrentUser,
    setMasterPassword,
    setIsUnlocked,
    avatarLaunchContext,
    setAvatarLaunchContext,
  } = useAppStore(
    useShallow((state) => ({
      appState: state.appState,
      setAppState: state.setAppState,
      language: state.language,
      setLanguage: state.setLanguage,
      currentUser: state.currentUser,
      userId: state.userId,
      masterPassword: state.masterPassword,
      isUnlocked: state.isUnlocked,
      setCurrentUser: state.setCurrentUser,
      setMasterPassword: state.setMasterPassword,
      setIsUnlocked: state.setIsUnlocked,
      avatarLaunchContext: state.avatarLaunchContext,
      setAvatarLaunchContext: state.setAvatarLaunchContext,
    })),
  );

  const mobile = useAppBootEffects({ language, setCurrentUser });

  // Data Layer Hook
  const {
    entries: storedEntries,
    principles,
    patternPrincipleLinks,
    addEntry,
    updateEntryRelatedIds,
    changeAIVisibility,
    appendSupplement,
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

  const sessionOpen = isUnlocked && (!passwordHash || !!masterPassword);
  const { controls, locking, draftWarning } = useVaultLock(
    sessionOpen && !!passwordHash,
    setAppState,
  );
  const [lowStorage, setLowStorage] = useState(false);
  const workspaceOpen = sessionOpen && !locking && isWorkspaceState(appState);
  useEffect(() => {
    if (!workspaceOpen || loading || loadError || !activeSpace()) return;
    let cancelled = false;
    let dispose: (() => void) | undefined;
    let stopMonitoring: (() => void) | undefined;
    void import('./services/storageHealth')
      .then(({ requestProtection, monitorCapacity }) => {
        if (!cancelled) {
          void requestProtection();
          stopMonitoring = monitorCapacity(() => setLowStorage(true));
        }
      })
      .catch(() => undefined);
    void import('./services/folderBackup')
      .then(({ startBackups }) => {
        if (!cancelled) dispose = startBackups();
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      dispose?.();
      stopMonitoring?.();
      setLowStorage(false);
    };
  }, [workspaceOpen, loading, loadError]);
  const { paletteOpen, setPaletteOpen } = useCommandPaletteToggle(workspaceOpen);
  const {
    entries,
    error: entryReadError,
    unreadableEntries,
  } = useReadableEntries(storedEntries, workspaceOpen, masterPassword);

  const { enterPendingOrPastMain, nowRoute, setNowRoute } = useAppEntryRouting({
    isUnlocked: sessionOpen,
    loading: loading || locking,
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

  const warmDelay =
    mobile && getMobileMainTab(appState) !== null
      ? 700
      : [AppState.PAST, AppState.FUTURE, AppState.NOW_AVATAR_CHAT].includes(appState)
        ? 4000
        : null;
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
    if (warmDelay === null) return;
    timer = window.setTimeout(() => {
      void warm(0);
    }, warmDelay);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [preloadMainModule, warmDelay]);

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

  const {
    sourceEntryId,
    closeSource,
    handlePersistNowRecord,
    handleSelectEntry: selectStoredEntry,
  } = useEntrySurfaceActions({
    addEntry,
    appState,
    navigate: handleMainModuleNavigate,
  });

  const handleSelectEntry = (entry: DiaryEntry) => {
    const stored = storedEntries.find((item) => item.id === entry.id);
    if (stored) selectStoredEntry(stored);
  };

  const mobileMainTab = getMobileMainTab(appState);
  useWorkspaceReady(!!loadError || (workspaceOpen && mobileMainTab !== 'now'));
  const navigateMainModule = (tab: Parameters<typeof handleMainModuleNavigate>[0]) => {
    if (tab === 'avatar') setAvatarLaunchContext(DEFAULT_AVATAR_CONTEXT);
    handleMainModuleNavigate(tab);
  };
  const navigateMobileTabWithAvatarContext = (tab: Parameters<typeof handleMobileTabChange>[0]) => {
    if (tab === 'avatar') setAvatarLaunchContext(DEFAULT_AVATAR_CONTEXT);
    handleMobileTabChange(tab);
  };
  const useMobileShell = shouldUseMobileShell(mobile, mobileMainTab);
  // A stale navigation action cannot mount a private screen without a valid session.
  const gateState =
    !sessionOpen && isWorkspaceState(appState)
      ? passwordHash
        ? AppState.LOGIN
        : AppState.COVER
      : appState;

  if (locking) return <div className="min-h-screen bg-[var(--ds-page)]" aria-busy="true" />;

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
      <div className="vector-app-shell min-h-screen font-sans relative vector-app-shell--light">
        {workspaceOpen && !reducedMotion && (
          <Suspense fallback={null}>
            <SpaceTimeBackground />
          </Suspense>
        )}

        {workspaceOpen && lowStorage && (
          <aside role="alert" className="storage-pressure">
            <span>
              {language === 'zh'
                ? '浏览器存储空间偏低，请到分身设置中备份。'
                : 'Browser storage is low. Back up in Companion settings.'}
            </span>
            <button type="button" onClick={() => setLowStorage(false)}>
              {language === 'zh' ? '关闭' : 'Dismiss'}
            </button>
          </aside>
        )}
        <AppCommandPaletteLayer
          open={paletteOpen}
          onOpenChange={setPaletteOpen}
          language={language}
          appState={appState}
          entries={entries}
          onNavigateMainModule={handleMainModuleNavigate}
          onSelectEntry={handleSelectEntry}
          onSetLanguage={setLanguage}
          onLockVault={controls.lockVault}
          onWipeData={
            passwordHash ? (activeSpace() ? () => setEraseOpen(true) : handleWipeData) : undefined
          }
        />

        {eraseOpen && sessionOpen && (
          <Suspense fallback={null}>
            <SpaceEraseDialog onCancel={() => setEraseOpen(false)} />
          </Suspense>
        )}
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

        {gateState === AppState.LOGIN && draftWarning && (
          <aside
            role="alert"
            className="fixed inset-x-4 top-3 z-[201] text-center text-sm text-[var(--ds-danger)]"
          >
            {language === 'zh'
              ? '已锁定。部分修改可能未保存，解锁后请检查。'
              : 'Locked. Some changes may not have been saved. Check after unlocking.'}
          </aside>
        )}
        {sessionOpen && appState === AppState.LOGIN && <SpaceOpening language={language} />}
        {!sessionOpen && (
          <AppEntryGateScreens
            appState={gateState}
            language={language}
            loading={loading}
            onCancelToCover={() => setAppState(AppState.COVER)}
            onOnboardingComplete={handleOnboardingComplete}
            onRecoveryPasswordReset={handleRecoveryPasswordReset}
            onReturningUserUnlock={handleReturningUserUnlock}
            onSetLanguage={setLanguage}
            onStartFromCover={handleStartFromCover}
            onTryDemo={onTryDemo}
            passwordHash={passwordHash}
            passwordSalt={passwordSalt}
          />
        )}

        {workspaceOpen && (
          <VaultLockContext.Provider value={controls}>
            <AppMainModuleScreens
              sourceEntryId={sourceEntryId}
              onCloseSource={closeSource}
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
              onNowRouteChange={handleNowRouteChange}
              onPersistNowRecord={handlePersistNowRecord}
              onChangeAIVisibility={changeAIVisibility}
              onAppendSupplement={(entryId, content, supplementId, aiVisibility) =>
                appendSupplement(entryId, content, supplementId, masterPassword, aiVisibility)
              }
              onRelatedEntriesResolved={updateEntryRelatedIds}
              actions={actions}
              onAddAction={addAction}
              onUpdateAction={updateAction}
              patternPrincipleLinks={patternPrincipleLinks}
              onAddPatternPrincipleLink={addPatternPrincipleLink}
              onUpdatePatternPrincipleLink={updatePatternPrincipleLink}
              onRemovePatternPrincipleLink={removePatternPrincipleLink}
              onSelectEntry={handleSelectEntry}
              principles={principles}
              guidingStars={selectedStars}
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
            />
          </VaultLockContext.Provider>
        )}
      </div>
    </ErrorBoundary>
  );
};

const App: React.FC = () => {
  const motionOff = useMotionDisabled();
  React.useLayoutEffect(() => {
    document.documentElement.toggleAttribute('data-still', motionOff);
    return () => document.documentElement.removeAttribute('data-still');
  }, [motionOff]);
  const [demoActive, setDemoActive] = useState(false);
  const language = useAppStore((state) => state.language);
  return demoActive ? (
    <Suspense fallback={null}>
      <DemoWorkspace
        language={language}
        onExit={() => setDemoActive(false)}
        onStartRecording={() => {
          replaceAppPath('/now');
          setDemoActive(false);
        }}
      />
    </Suspense>
  ) : (
    <RealApp onTryDemo={() => setDemoActive(true)} />
  );
};

export default App;
