# File: App.tsx

```tsx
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
import { isMobileExperience, removeObsoletePreviewQuery, replaceAppPath } from './lib/previewMode';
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
    if (tab === 'avatar') setAvatarLaunchContext(DEFAULT_AVATAR_CONTEXT);
    handleMainModuleNavigate(tab);
  };
  const navigateMobileTabWithAvatarContext = (tab: Parameters<typeof handleMobileTabChange>[0]) => {
    if (tab === 'avatar') setAvatarLaunchContext(DEFAULT_AVATAR_CONTEXT);
    handleMobileTabChange(tab);
  };
  const changeNowRoute = (route: Parameters<typeof handleNowRouteChange>[0]) => {
    if (route === 'avatar-chat') setAvatarLaunchContext({ mode: 'capture', source: 'now' });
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
    ? <DemoWorkspace language={language} onExit={() => setDemoActive(false)} onStartRecording={() => { replaceAppPath('/now'); setDemoActive(false); }} />
    : <RealApp onTryDemo={() => setDemoActive(true)} />;
};

export default App;
```


# File: features/now/components/NowPage.tsx

```tsx
import { tagLabel } from '../constants/tags';
import { useAvatarLanguage } from '../../../hooks/useSharedLanguage';
import React, { useEffect, useRef, useState } from 'react';
import { Anchor, ArrowLeft, Image, Link as LinkIcon, Plus, Video, Trash2 } from 'lucide-react';
import { CONFIG } from '../constants/config';
import { useMaterialPicker } from '../hooks/useMaterialPicker';
import { getCanSend, getDisabledSendReason, isDraftEmpty } from '../state/nowRules';
import type { Material, NowDraft, NowRoute } from '../types/now';
import { MaterialPreview } from './MaterialPreview';
import { normalizeWebMaterialUrl } from '../../../lib/materialPersistence';
import { SilkFocusIsland } from '../../../components/silk/SilkFocusIsland';
import { SilkButton } from '../../../components/silk/SilkButton';
import { SilkModal } from '../../../components/silk/SilkModal';

interface NowPageProps {
  draft: NowDraft;
  setDraft: (updater: NowDraft | ((draft: NowDraft) => NowDraft)) => void;
  sending: boolean;
  onSend: () => void;
  onSaveDraft: () => Promise<boolean>;
  onDiscardDraft: () => Promise<boolean>;
  onExit: () => void;
  onRouteChange: (route: NowRoute) => void;
  showToast: (message: string) => void;
  mobileShell?: boolean;
}

export const NowPage: React.FC<NowPageProps> = ({
  draft,
  setDraft,
  sending,
  onSend,
  onSaveDraft,
  onDiscardDraft,
  onExit,
  onRouteChange,
  showToast,
  mobileShell = false,
}) => {
  const { t, language } = useAvatarLanguage();
  const [pastedUrl, setPastedUrl] = useState('');
  const [linkEditing, setLinkEditing] = useState<string | null>(null);
  const [linkValue, setLinkValue] = useState('');
  const linkDialog = useRef<HTMLDialogElement>(null);
  const linkInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (linkEditing === null) return;
    const node = linkDialog.current;
    const opener = document.activeElement as HTMLElement | null;
    node?.showModal();
    linkInput.current?.focus();
    return () => {
      node?.close();
      if (opener?.isConnected) opener.focus();
    };
  }, [linkEditing]);
  const [materialMenuOpen, setMaterialMenuOpen] = useState(false);
  const [removedMaterial, setRemovedMaterial] = useState<{
    material: Material;
    index: number;
  } | null>(null);
  const [exitOpen, setExitOpen] = useState(false);
  const [exiting, setExiting] = useState(false);
  const exitInFlight = useRef(false);
  const finishExit = async (discard: boolean) => {
    if (exitInFlight.current || sending || picker.isReading()) return;
    exitInFlight.current = true;
    setExiting(true);
    try {
      if (!(await (discard ? onDiscardDraft() : onSaveDraft()))) {
        showToast(
          discard
            ? t('草稿未能清除，请重试', 'Could not clear the draft. Please retry.')
            : t(
                '草稿保存失败，请继续编辑并重试',
                'Could not save the draft. Keep editing and retry.',
              ),
        );
        return;
      }
      setExitOpen(false);
      if (discard) {
        picker.clearFailures();
        setPastedUrl('');
      } else onExit();
    } catch {
      showToast(
        discard
          ? t('草稿未能清除，请重试', 'Could not clear the draft. Please retry.')
          : t(
              '草稿保存失败，请继续编辑并重试',
              'Could not save the draft. Keep editing and retry.',
            ),
      );
    } finally {
      exitInFlight.current = false;
      setExiting(false);
    }
  };
  const picker = useMaterialPicker({
    materials: draft.materials,
    onAdd: (materials) => {
      setDraft((current) => ({ ...current, materials: [...current.materials, ...materials] }));
    },
    onError: showToast,
  });
  const canSend = getCanSend(draft) && !picker.failures.length;
  const tagSummary = [...draft.event_tags, ...draft.mood_tags]
    .map((tag) => tagLabel(tag, language))
    .join(' · ');

  const handleImageImport = () => {
    setMaterialMenuOpen(false);
    picker.openImagePicker();
  };

  const handleVideoImport = () => {
    setMaterialMenuOpen(false);
    picker.openVideoPicker();
  };

  const handleLinkImport = () => {
    setMaterialMenuOpen(false);
    setLinkValue('');
    setLinkEditing('');
  };

  const handleBack = () => {
    if (sending || exitInFlight.current || picker.isReading()) return;
    if (picker.hasFailures()) {
      showToast(t('请重试或移除未读取的素材', 'Retry or remove the unread attachments.'));
      return;
    }
    if (isDraftEmpty(draft)) {
      onExit();
      return;
    }
    void finishExit(false);
  };

  const removeMaterial = (id: string) => {
    if (sending || exitInFlight.current || picker.isReading()) return;
    const index = draft.materials.findIndex((material) => material.id === id);
    if (index < 0) return;
    setRemovedMaterial({ material: draft.materials[index], index });
    setDraft((current) => ({
      ...current,
      materials: current.materials
        .filter((material) => material.id !== id)
        .map((material, index) => ({ ...material, sort_order: index })),
    }));
  };
  const moveMaterial = (id: string, offset: number) => {
    setDraft((current) => {
      const materials = [...current.materials];
      const from = materials.findIndex((item) => item.id === id);
      const to = from + offset;
      if (from < 0 || to < 0 || to >= materials.length) return current;
      [materials[from], materials[to]] = [materials[to], materials[from]];
      return {
        ...current,
        materials: materials.map((item, index) => ({ ...item, sort_order: index })),
      };
    });
  };
  const updateMaterialDescription = (id: string, description: string) => {
    if (sending || exitInFlight.current || picker.isReading()) return;
    setDraft((current) => ({
      ...current,
      materials: current.materials.map((material) =>
        material.id === id ? { ...material, description } : material,
      ),
    }));
  };
  const replaceMaterialLink = (id: string) => {
    if (sending || exitInFlight.current || picker.isReading()) return;
    const material = draft.materials.find((candidate) => candidate.id === id);
    if (!material) return;
    setLinkValue(material.url);
    setLinkEditing(id);
  };
  const submitLink = () => {
    if (sending || exiting) return;
    const url = normalizeWebMaterialUrl(linkValue);
    if (!url) {
      showToast(t('请输入有效的网页链接', 'Enter a valid web link.'));
      return;
    }
    if (linkEditing === '') {
      if (!picker.addLink(url)) return;
    } else {
      setDraft((current) => ({
        ...current,
        materials: current.materials.map((candidate) =>
          candidate.id === linkEditing
            ? { ...candidate, url, meta: { ...candidate.meta, title: url } }
            : candidate,
        ),
      }));
    }
    setLinkEditing(null);
  };

  return (
    // File drop and paste complement the keyboard-accessible file picker.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <main
      className="now-page"
      data-testid="now-page"
      onPaste={(event) => {
        if (!event.clipboardData.files.length) {
          const text = event.clipboardData.getData('text/plain').trim();
          if (/^(https?:\/\/|www\.)\S+$/i.test(text) && normalizeWebMaterialUrl(text))
            setPastedUrl(text);
          return;
        }
        if (sending || exiting || picker.isReading()) {
          event.preventDefault();
          return;
        }
        void picker.addFiles(event.clipboardData.files);
        if (!event.clipboardData.getData('text/plain')) event.preventDefault();
      }}
      onDragOver={(event) => {
        if (Array.from(event.dataTransfer.types).includes('Files')) event.preventDefault();
      }}
      onDrop={(event) => {
        if (!event.dataTransfer.files.length) return;
        event.preventDefault();
        if (!sending && !exiting && !picker.isReading())
          void picker.addFiles(event.dataTransfer.files);
      }}
    >
      <dialog
        ref={linkDialog}
        className="now-exit-dialog now-link-dialog"
        aria-labelledby="now-link-title"
        onCancel={() => setLinkEditing(null)}
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            submitLink();
          }}
        >
          <h2 id="now-link-title">
            {linkEditing ? t('替换链接', 'Replace link') : t('添加链接', 'Add link')}
          </h2>
          <label htmlFor="now-link-url" className="sr-only">
            {t('网页链接', 'Web link')}
          </label>
          <input
            id="now-link-url"
            ref={linkInput}
            type="text"
            inputMode="url"
            autoComplete="url"
            placeholder="example.com"
            value={linkValue}
            onChange={(event) => setLinkValue(event.target.value)}
          />
          <div className="now-exit-dialog__actions">
            <button type="submit" disabled={sending || exiting || picker.reading}>
              {t('确定', 'Confirm')}
            </button>
            <button type="button" onClick={() => setLinkEditing(null)}>
              {t('取消', 'Cancel')}
            </button>
          </div>
        </form>
      </dialog>
      <header className="now-header">
        <button
          type="button"
          className="now-icon-button"
          onClick={handleBack}
          disabled={sending || exiting || picker.reading}
          aria-label={mobileShell ? t('返回过去', 'Back to Past') : t('返回', 'Back')}
        >
          <ArrowLeft size={20} />
        </button>
        <time className="now-time" dateTime={draft.record_time}>
          {draft.display_time}
        </time>
        {isDraftEmpty(draft) ? (
          <span className="now-header__spacer" aria-hidden="true" />
        ) : (
          <button
            type="button"
            className="now-tool-button"
            aria-label={t('清空草稿', 'Clear draft')}
            disabled={sending || exiting || picker.reading}
            onClick={() => setExitOpen(true)}
          >
            <Trash2 size={16} aria-hidden="true" />
          </button>
        )}
      </header>

      <div className={`now-card${isDraftEmpty(draft) ? ' now-card--empty' : ''}`}>
        <section className="now-editor">
          <SilkFocusIsland className="now-editor__surface">
            <label htmlFor="now-record-text" className="sr-only">
              {t('此刻发生了什么？', 'What is happening now?')}
            </label>
            <textarea
              id="now-record-text"
              value={draft.text}
              maxLength={CONFIG.MAX_TEXT_LENGTH}
              disabled={sending || exiting}
              onChange={(event) =>
                setDraft((current) => ({ ...current, text: event.target.value }))
              }
              placeholder={t('写下此刻', 'Write about this moment')}
              aria-describedby={
                draft.text.length >= CONFIG.MAX_TEXT_LENGTH * 0.9 ? 'now-record-count' : undefined
              }
            />
            {draft.text.length >= CONFIG.MAX_TEXT_LENGTH * 0.9 && (
              <div className="now-editor__meta">
                <span id="now-record-count" aria-live="polite">
                  {draft.text.length}/{CONFIG.MAX_TEXT_LENGTH}
                </span>
              </div>
            )}
          </SilkFocusIsland>
        </section>

        {pastedUrl && (
          <div className="now-pasted-link">
            <button
              type="button"
              disabled={sending || exiting || picker.reading}
              onClick={() => {
                if (picker.addLink(pastedUrl)) setPastedUrl('');
              }}
            >
              {t('添加为链接', 'Add as link')}
            </button>
            <button
              type="button"
              aria-label={t('忽略链接建议', 'Dismiss link suggestion')}
              onClick={() => setPastedUrl('')}
            >
              {t('关闭', 'Close')}
            </button>
          </div>
        )}
        {picker.failures.map((item) => (
          <div key={item.id} className="now-material-failure" role="alert">
            <span>
              {item.file.name} · {t('读取失败', 'Read failed')}
            </span>
            <button
              type="button"
              disabled={picker.reading}
              onClick={() => void picker.retryFailure(item.id)}
            >
              {t('重试', 'Retry')}
            </button>
            <button
              type="button"
              disabled={picker.reading}
              onClick={() => picker.removeFailure(item.id)}
            >
              {t('移除', 'Remove')}
            </button>
          </div>
        ))}
        {(draft.materials.length > 0 || removedMaterial) && (
          <div className="now-materials-row">
            {draft.materials.length > 0 && (
              <MaterialPreview
                materials={draft.materials}
                onRemove={removeMaterial}
                onMove={moveMaterial}
                onUpdateDescription={updateMaterialDescription}
                onReplaceLink={replaceMaterialLink}
              />
            )}
            {removedMaterial && (
              <button
                type="button"
                onClick={() => {
                  const { material, index } = removedMaterial;
                  setDraft((current) => {
                    if (current.materials.some((item) => item.id === material.id)) return current;
                    const next = [...current.materials];
                    next.splice(Math.min(index, next.length), 0, material);
                    return {
                      ...current,
                      materials: next.map((item, position) => ({ ...item, sort_order: position })),
                    };
                  });
                  setRemovedMaterial(null);
                }}
              >
                {t('撤销删除素材', 'Undo attachment removal')}
              </button>
            )}
          </div>
        )}

        <div className="now-actions">
          <div className="now-tool-row">
            <button
              type="button"
              className="now-anchor-point"
              onClick={() => onRouteChange('tags')}
              disabled={sending || exiting || picker.reading}
              aria-label={t('心情与事件', 'Mood and events')}
            >
              <span className="now-anchor-point__icon" aria-hidden="true">
                <Anchor size={20} />
              </span>
              <span className="now-anchor-point__meta">
                <span className="now-anchor-point__summary" title={tagSummary || undefined}>
                  {tagSummary || t('标签', 'Tags')}
                </span>
              </span>
            </button>
            <button
              type="button"
              className={`now-tool-button now-tool-button--add ${materialMenuOpen ? 'is-open' : ''}`}
              disabled={sending || exiting || picker.reading}
              aria-label={
                materialMenuOpen
                  ? t('收起素材', 'Hide attachments')
                  : t('添加素材', 'Add attachment')
              }
              aria-expanded={materialMenuOpen}
              onClick={() => setMaterialMenuOpen((open) => !open)}
            >
              <Plus size={21} />
            </button>
          </div>
          {materialMenuOpen ? (
            <div className="now-material-popover" aria-label={t('素材类型', 'Attachment type')}>
              <button
                type="button"
                className="now-tool-button"
                disabled={sending || exiting || picker.reading}
                aria-label={t('图片', 'Image')}
                onClick={handleImageImport}
              >
                <Image size={19} aria-hidden="true" />
                <span>{t('图片', 'Image')}</span>
              </button>
              <button
                type="button"
                className="now-tool-button"
                disabled={sending || exiting || picker.reading}
                aria-label={t('视频', 'Video')}
                onClick={handleVideoImport}
              >
                <Video size={19} aria-hidden="true" />
                <span>{t('视频', 'Video')}</span>
              </button>
              <button
                type="button"
                className="now-tool-button"
                disabled={sending || exiting || picker.reading}
                aria-label={t('链接', 'Link')}
                onClick={handleLinkImport}
              >
                <LinkIcon size={19} aria-hidden="true" />
                <span>{t('链接', 'Link')}</span>
              </button>
            </div>
          ) : null}
        </div>

        <footer className="now-bottom-bar">
          <SilkButton
            type="button"
            variant="primary"
            className="now-send-button"
            data-state={sending ? 'loading' : canSend ? 'enabled' : 'disabled'}
            onClick={() => {
              if (picker.isReading() || sending || exiting) return;
              if (picker.hasFailures()) {
                showToast(t('请重试或移除未读取的素材', 'Retry or remove the unread attachments.'));
                return;
              }
              const reason = getDisabledSendReason(draft);
              if (reason) {
                showToast(t(reason));
                return;
              }
              onSend();
            }}
            aria-label={t('保存到过去', 'Save to Past')}
            aria-busy={sending || picker.reading}
            disabled={sending || exiting || picker.reading || picker.failures.length > 0}
          >
            <span>
              {picker.reading
                ? t('素材读取中…', 'Reading attachments…')
                : sending
                  ? t('保存中…', 'Saving…')
                  : t('保存', 'Save')}
            </span>
          </SilkButton>
        </footer>
      </div>
      <SilkModal open={exitOpen} title={t('清空草稿？', 'Clear draft?')} onClose={() => { if (!exiting) setExitOpen(false); }} className="now-exit-dialog">
          <div className="now-exit-dialog__actions">
            <SilkButton variant="secondary"
              disabled={exiting}
              type="button"
              onClick={() => setExitOpen(false)}
            >
              {t('继续编辑', 'Keep editing')}
            </SilkButton>
            <SilkButton variant="danger" disabled={exiting} onClick={() => void finishExit(true)}>
              {t('确认清空', 'Confirm clear')}
            </SilkButton>
          </div>
      </SilkModal>
      <input
        ref={picker.imageInputRef}
        hidden
        type="file"
        accept="image/*"
        multiple
        onChange={(event) => {
          void picker.addFiles(event.target.files, 'image');
          event.target.value = '';
        }}
      />
      <input
        ref={picker.videoInputRef}
        hidden
        type="file"
        accept="video/*"
        onChange={(event) => {
          void picker.addFiles(event.target.files, 'video');
          event.target.value = '';
        }}
      />
    </main>
  );
};
```


# File: features/past/PastRepository.tsx

```tsx
import '../../styles/lazy/past.css';
import { usePastRecordProcessing } from '../mobile/usePastRecordProcessing';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Search, Trash2, X } from 'lucide-react';
import { TRANSLATIONS } from '../../constants';
import type {
  DiaryEntry,
  Language,
  PatternPrincipleLink,
  PatternPrincipleLinkStatus,
  PatternPrincipleRelation,
  Principle,
  PrincipleApplication,
  Theme,
} from '../../types';
import { PastActionDialog } from '../../components/PastActionDialog';
import { SilkButton } from '../../components/silk/SilkButton';
import { SilkSegmentedTabs } from '../../components/silk/SilkSegmentedTabs';
import { ArchivePrinciplesView } from './ArchivePrinciplesView';
import { MobilePastTimelineEntry } from '../mobile/MobilePastTimelineEntry';
import type { PastRepositorySection } from '../mobile/types';
import type { ActionDraftContext, PracticeReflectionContext } from '../../types/future';
import type { PrincipleRevisionKind } from '../../services/principleRevision';
import { currentPrinciples } from '../../services/principleRevision';
import { filterPastEntries, searchPastEntriesWithMatchKind } from '../mobile/pastSearch';

interface PastRepositoryProps {
  onOpenFutureAction?: (context: ActionDraftContext) => void;
  archiveMode?: boolean;
  onAppendSupplement?: (
    entryId: string,
    content: string,
    supplementId: string,
    aiVisibility: 'private' | 'allowed',
  ) => Promise<void>;
  onChangeAIVisibility?: (entryId: string, aiVisibility: 'private' | 'allowed') => Promise<void>;
  draftPassword?: string | null;
  onRelatedEntriesResolved?: (entryId: string, ids: string[]) => void | Promise<void>;
  /** Allows a deliberate cross-module handoff, such as an action that is ready to be reflected on. */
  initialSection?: PastRepositorySection;
  initialQuery?: string;
  onViewChange?: (view: { section: PastRepositorySection; query: string }) => void;
  practiceReflectionContext?: PracticeReflectionContext | null;
  onPracticeReflectionContextDismiss?: () => void;
  onOpenFutureGoal?: (goalId: string) => void;
  language: Language;
  theme?: Theme;
  entries: DiaryEntry[];
  principles: Principle[];
  onAddPrinciple: (
    text: string,
    year: number,
    showOnHome: boolean,
    derivedFromEntryIds?: string[],
    application?: PrincipleApplication,
    sourcePatternIds?: string[],
    tags?: string[],
    derivedFromPracticeIds?: string[],
  ) => void;
  onDeletePrinciple: (id: string) => void;
  onUpdatePrinciple: (principle: Principle) => void;
  onRevisePrinciple?: (
    original: Principle,
    text: string,
    revisionKind: PrincipleRevisionKind,
  ) => void | Promise<void>;
  /** @deprecated Legacy linkage is retained in storage for avatar context only. */
  patternPrincipleLinks?: PatternPrincipleLink[];
  onAddPatternPrincipleLink?: (
    patternId: string,
    principleId: string,
    relation?: PatternPrincipleRelation,
    status?: PatternPrincipleLinkStatus,
  ) => void;
  onUpdatePatternPrincipleLink?: (link: PatternPrincipleLink) => void;
  onRemovePatternPrincipleLink?: (id: string) => void;
  onSelectEntry: (entry: DiaryEntry) => void;
  onDeleteEntries: (ids: string[], retainDerivedKnowledge?: boolean) => Promise<void> | void;
}

const getSourceDateLabel = (value: number, language: Language) =>
  new Date(value).toLocaleDateString(language === 'zh' ? 'zh-CN' : 'en-US');

const getSafeTimestamp = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) ? value : 0;

const TIMELINE_RENDER_BATCH_SIZE = 100;

export const PastRepository: React.FC<PastRepositoryProps> = ({
  onOpenFutureAction,
  archiveMode = false,
  onRelatedEntriesResolved,
  onAppendSupplement,
  onChangeAIVisibility,
  draftPassword,
  initialSection,
  initialQuery = '',
  onViewChange,
  practiceReflectionContext,
  onPracticeReflectionContextDismiss,
  language,
  theme = 'dark',
  entries,
  principles,
  onAddPrinciple,
  onDeletePrinciple,
  onUpdatePrinciple,
  onRevisePrinciple,
  onSelectEntry,
  onDeleteEntries,
}) => {
  const processing = usePastRecordProcessing(entries, onRelatedEntriesResolved);
  const t = TRANSLATIONS[language];
  const [section, setSection] = useState<PastRepositorySection>(initialSection ?? 'timeline');
  useEffect(() => {
    if (initialSection) setSection(initialSection);
  }, [initialSection]);
  const [deleting, setDeleting] = useState(false);
  const [filters, setFilters] = useState({ from: '', to: '', tag: '', material: '' });
  const hasFilters = Object.values(filters).some(Boolean);
  const [timelineQuery, setTimelineQuery] = useState(initialQuery);
  const [timelineRenderLimit, setTimelineRenderLimit] = useState(TIMELINE_RENDER_BATCH_SIZE);
  useEffect(() => {
    onViewChange?.({ section, query: timelineQuery });
  }, [section, timelineQuery, onViewChange]);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedEntryIds, setSelectedEntryIds] = useState<Set<string>>(() => new Set());
  const [deleteStatus, setDeleteStatus] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [retainDerivedKnowledge, setRetainDerivedKnowledge] = useState(true);
  // This is deliberately session-only: it explains the consequence of the
  // user's most recent deletion without turning a past action into permanent UI.
  const [clearedDerivedKnowledge, setClearedDerivedKnowledge] = useState(false);
  const bulkManagerRef = useRef<HTMLDialogElement>(null);
  const normalizedTimelineQuery = timelineQuery.trim();
  const hasTimelineQuery = normalizedTimelineQuery.length > 0 || hasFilters;
  const safeEntries = useMemo(() => (Array.isArray(entries) ? entries : []), [entries]);
  const safePrinciples = useMemo(() => (Array.isArray(principles) ? principles : []), [principles]);
  const activePrinciples = useMemo(() => currentPrinciples(safePrinciples), [safePrinciples]);
  const timelineResults = useMemo(() => {
    const active = filterPastEntries(safeEntries, filters).sort(
      (a, b) => getSafeTimestamp(b.createdAt) - getSafeTimestamp(a.createdAt),
    );
    return searchPastEntriesWithMatchKind(active, normalizedTimelineQuery);
  }, [safeEntries, normalizedTimelineQuery, filters]);
  const visibleEntryIds = useMemo(
    () => timelineResults.map(({ entry }) => entry.id),
    [timelineResults],
  );
  const timelineRows = timelineResults.map(({ entry, match }) => ({
    entry,
    match,
    id: entry.id,
    createdAt: entry.createdAt,
  }));
  const renderedTimelineRows = timelineRows.slice(0, timelineRenderLimit);
  const hasMoreTimelineRows = timelineRows.length > renderedTimelineRows.length;
  const allVisibleSelected =
    visibleEntryIds.length > 0 && visibleEntryIds.every((id) => selectedEntryIds.has(id));

  const exitSelectionMode = useCallback(() => {
    setSelectionMode(false);
    setSelectedEntryIds(new Set());
  }, []);

  const toggleEntrySelection = useCallback((id: string) => {
    setSelectedEntryIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleSelectAll = () => {
    setSelectedEntryIds((current) => {
      const next = new Set(current);
      if (allVisibleSelected) visibleEntryIds.forEach((id) => next.delete(id));
      else visibleEntryIds.forEach((id) => next.add(id));
      return next;
    });
  };

  const handleDeleteSelected = async () => {
    if (deleting) return;
    const ids = [...selectedEntryIds];
    if (ids.length === 0) return;
    setDeleting(true);
    try {
      await onDeleteEntries(ids, retainDerivedKnowledge);
      setClearedDerivedKnowledge(!retainDerivedKnowledge);
      setDeleteStatus(
        language === 'zh'
          ? retainDerivedKnowledge
            ? `已删除 ${ids.length} 条记录；分身已形成的理解与已确认沉淀已保留。`
            : `已删除 ${ids.length} 条记录；分身已形成的理解与已确认沉淀已同步清理。`
          : retainDerivedKnowledge
            ? `Deleted ${ids.length} records; avatar understandings and my principles were kept.`
            : `Deleted ${ids.length} records; avatar understandings and my principles were removed.`,
      );
      setDeleteOpen(false);
      exitSelectionMode();
    } catch (error) {
      setDeleteStatus(error instanceof Error ? error.message : '删除失败，请重试');
    } finally {
      setDeleting(false);
    }
  };

  useEffect(() => {
    if (section !== 'timeline') exitSelectionMode();
  }, [section, exitSelectionMode]);

  useEffect(() => {
    setTimelineRenderLimit(TIMELINE_RENDER_BATCH_SIZE);
    setSelectedEntryIds(new Set());
  }, [normalizedTimelineQuery, filters]);

  // Managing records is a task of its own.  A native modal puts it in the
  // browser's top layer, so neither the previous page nor the main navigation
  // can remain visible or receive touches while it is open.
  useEffect(() => {
    const dialog = bulkManagerRef.current;
    if (!dialog) return;

    if (selectionMode && !dialog.open) {
      dialog.showModal();
      const previousOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = previousOverflow;
        if (dialog.open) dialog.close();
      };
    }
  }, [selectionMode]);
  const sections: { id: PastRepositorySection; label: string }[] = [
    {
      id: 'timeline' as const,
      label: language === 'zh' ? '回看' : 'Review',
    },
    {
      id: 'principle' as const,
      label: language === 'zh' ? '沉淀' : 'Insights',
    },
  ];

  const renderTimelineRows = (isManaging = false) => {
    if (timelineRows.length === 0) {
      return (
        <p className="mobile-past-empty" role="status" aria-live="polite">
          {hasTimelineQuery
            ? language === 'zh'
              ? '没有找到相关记录。'
              : 'No matching records found.'
            : language === 'zh'
              ? '还没有记录。'
              : 'No records yet.'}
        </p>
      );
    }

    return (
      <>
        <ul className="mobile-past-timeline__list">
          {renderedTimelineRows.map((row, index) => (
            <React.Fragment key={row.id}>
              {(index === 0 ||
                getSourceDateLabel(row.createdAt, language) !==
                  getSourceDateLabel(renderedTimelineRows[index - 1].createdAt, language)) && (
                <li className="mobile-past-date-group">
                  <h3>{getSourceDateLabel(row.createdAt, language)}</h3>
                </li>
              )}
              <li key={row.id}>
                <MobilePastTimelineEntry
                  searchQuery={normalizedTimelineQuery}
                  draftPassword={draftPassword}
                  onAppendSupplement={onAppendSupplement}
                  onChangeAIVisibility={onChangeAIVisibility}
                  entry={row.entry}
                  searchMatchKind={row.match}
                  highlight={!isManaging && !hasTimelineQuery && index === 0}
                  language={language}
                  selectionMode={isManaging}
                  selected={selectedEntryIds.has(row.id)}
                  onToggleSelection={toggleEntrySelection}
                />
              </li>
            </React.Fragment>
          ))}
        </ul>
        {hasMoreTimelineRows && (
          <button
            type="button"
            className="mobile-past-load-more"
            onClick={() => setTimelineRenderLimit((limit) => limit + TIMELINE_RENDER_BATCH_SIZE)}
          >
            {language === 'zh'
              ? `加载更多（剩余 ${timelineRows.length - renderedTimelineRows.length} 条）`
              : `Load more (${timelineRows.length - renderedTimelineRows.length} remaining)`}
          </button>
        )}
      </>
    );
  };

  return (
    <section className="mobile-past-page" data-testid="past-page">
      {processing.error && (
        <div role="alert">
          {language === 'zh'
            ? processing.error
            : 'Avatar extraction is pending; your records are saved'}{' '}
          <button type="button" onClick={processing.retry}>
            {language === 'zh' ? '重试' : 'Retry'}
          </button>
        </div>
      )}
      <SilkSegmentedTabs<PastRepositorySection>
        className="mobile-past-page__segments"
        label={language === 'zh' ? '过去分区' : 'Past sections'}
        tabs={sections}
        value={section}
        onChange={setSection}
      />

      <section className="mobile-past-page__body">
        {section === 'timeline' && (
          <div className="mobile-past-timeline">
            <div className="mobile-past-search-row">
              <div className="mobile-past-search">
                <Search className="h-4 w-4" aria-hidden="true" />
                <input
                  type="text"
                  aria-label={language === 'zh' ? '搜索记录' : 'Search records'}
                  value={timelineQuery}
                  onChange={(event) => {
                    setTimelineQuery(event.target.value);
                    setSelectedEntryIds(new Set());
                  }}
                  placeholder={language === 'zh' ? '搜索关键词或标签' : 'Search keywords or tags'}
                />
                {timelineQuery.length > 0 && (
                  <button
                    type="button"
                    className="mobile-past-search__clear"
                    aria-label={language === 'zh' ? '清除搜索' : 'Clear search'}
                    onClick={() => {
                      setTimelineQuery('');
                      setSelectedEntryIds(new Set());
                    }}
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
              <button
                type="button"
                className="mobile-past-selection-toggle"
                onClick={() => {
                  setDeleteStatus('');
                  setSelectionMode(true);
                }}
              >
                {language === 'zh' ? '选择' : 'Select'}
              </button>
            </div>
            <details className="past-search-filters">
              <summary>
                {language === 'zh' ? '筛选' : 'Filter'}
                {hasFilters ? ' · 已启用' : ''}
              </summary>
              <div className="past-search-filters__fields">
                <label>
                  开始日期
                  <input
                    type="date"
                    value={filters.from}
                    onChange={(e) => setFilters({ ...filters, from: e.target.value })}
                  />
                </label>
                <label>
                  结束日期
                  <input
                    type="date"
                    value={filters.to}
                    onChange={(e) => setFilters({ ...filters, to: e.target.value })}
                  />
                </label>
                <label>
                  标签
                  <select
                    value={filters.tag}
                    onChange={(e) => setFilters({ ...filters, tag: e.target.value })}
                  >
                    <option value="">全部标签</option>
                    {Array.from(new Set(safeEntries.flatMap((e) => e.tags ?? [])))
                      .sort()
                      .map((tag) => (
                        <option key={tag}>{tag}</option>
                      ))}
                  </select>
                </label>
                <label>
                  素材类型
                  <select
                    value={filters.material}
                    onChange={(e) => setFilters({ ...filters, material: e.target.value })}
                  >
                    <option value="">全部类型</option>
                    <option value="text">纯文字</option>
                    <option value="image">图片</option>
                    <option value="audio">音频</option>
                    <option value="video">视频</option>
                    <option value="link">链接</option>
                  </select>
                </label>
              </div>
              {filters.from && filters.to && filters.from > filters.to && (
                <p role="alert">开始日期不能晚于结束日期。</p>
              )}
              {hasFilters && (
                <button
                  type="button"
                  onClick={() => setFilters({ from: '', to: '', tag: '', material: '' })}
                >
                  清除筛选
                </button>
              )}
            </details>
            {hasTimelineQuery && (
              <p className="mobile-past-search-result-count" role="status">
                {language === 'zh'
                  ? `找到 ${timelineRows.length} 条记录`
                  : `${timelineRows.length} records found`}
              </p>
            )}
            {deleteStatus && (
              <p className="mobile-past-delete-status" role="status">
                {deleteStatus}
              </p>
            )}
            {renderTimelineRows()}
          </div>
        )}

        {selectionMode && (
          <dialog
            ref={bulkManagerRef}
            className="past-bulk-editor-screen"
            aria-label={language === 'zh' ? '管理记录' : 'Manage records'}
            onCancel={(event) => {
              event.preventDefault();
              if (!deleting && !deleteOpen) exitSelectionMode();
            }}
          >
            <header className="past-bulk-editor-screen__header">
              <button
                type="button"
                aria-label={language === 'zh' ? '返回回看' : 'Back to review'}
                onClick={exitSelectionMode}
              >
                <ArrowLeft aria-hidden="true" />
              </button>
              <div>
                <p>{language === 'zh' ? '回看' : 'Review'}</p>
                <h2>{language === 'zh' ? '管理记录' : 'Manage records'}</h2>
              </div>
              <button
                type="button"
                className="past-bulk-editor-screen__select-all"
                onClick={toggleSelectAll}
              >
                {allVisibleSelected
                  ? language === 'zh'
                    ? '取消全选'
                    : 'Deselect all'
                  : language === 'zh'
                    ? '全选'
                    : 'Select all'}
              </button>
            </header>
            <div className="past-bulk-editor-screen__content">
              <p className="past-bulk-editor-screen__count" aria-live="polite">
                {language === 'zh'
                  ? `已选 ${selectedEntryIds.size} 条`
                  : `${selectedEntryIds.size} selected`}
              </p>
              {renderTimelineRows(true)}
            </div>
            <footer className="past-bulk-editor-screen__footer">
              <SilkButton
                variant="danger"
                type="button"
                disabled={deleting || selectedEntryIds.size === 0}
                onClick={() => {
                  setRetainDerivedKnowledge(true);
                  setDeleteStatus('');
                  setDeleteOpen(true);
                }}
              >
                <Trash2 aria-hidden="true" />
                {language === 'zh'
                  ? `删除 ${selectedEntryIds.size} 条`
                  : `Delete ${selectedEntryIds.size}`}
              </SilkButton>
            </footer>
            {deleteOpen && (
              <PastActionDialog
                title={
                  language === 'zh'
                    ? `删除 ${selectedEntryIds.size} 条记录？`
                    : `Delete ${selectedEntryIds.size} records?`
                }
                onCancel={() => setDeleteOpen(false)}
                busy={deleting}
              >
                <p>{language === 'zh' ? '删除后无法恢复。' : 'This cannot be undone.'}</p>
                <label>
                  <input
                    type="checkbox"
                    checked={retainDerivedKnowledge}
                    disabled={deleting}
                    onChange={(event) => setRetainDerivedKnowledge(event.target.checked)}
                  />
                  {language === 'zh'
                    ? '保留分身已形成的理解与已确认沉淀'
                    : 'Keep avatar understandings and confirmed insights'}
                </label>
                {!retainDerivedKnowledge && (
                  <p>
                    {language === 'zh'
                      ? '分身已形成的理解与已确认沉淀也将同步清理。'
                      : 'Avatar understandings and confirmed insights will also be removed.'}
                  </p>
                )}
                {deleteStatus && <p role="alert">{deleteStatus}</p>}
                <div className="past-action-dialog__actions">
                  <SilkButton
                    variant="secondary"
                    data-cancel
                    disabled={deleting}
                    onClick={() => setDeleteOpen(false)}
                  >
                    {language === 'zh' ? '取消' : 'Cancel'}
                  </SilkButton>
                  <SilkButton variant="danger" disabled={deleting} onClick={handleDeleteSelected}>
                    {language === 'zh' ? (deleting ? '删除中…' : '确认删除') : 'Delete'}
                  </SilkButton>
                </div>
              </PastActionDialog>
            )}
          </dialog>
        )}

        {section === 'principle' && (
          <div className="mobile-past-experience">
            <ArchivePrinciplesView
              onOpenFutureAction={onOpenFutureAction}
              theme={theme}
              language={language}
              t={t}
              principles={safePrinciples}
              onAddPrinciple={onAddPrinciple}
              onDeletePrinciple={onDeletePrinciple}
              onUpdatePrinciple={onUpdatePrinciple}
              onRevisePrinciple={onRevisePrinciple}
              displayFirst={!archiveMode}
              practiceReflectionContext={practiceReflectionContext}
              onPracticeReflectionContextDismiss={onPracticeReflectionContextDismiss}
              emptyReason={clearedDerivedKnowledge ? 'source-deletion' : undefined}
            />
          </div>
        )}
      </section>
    </section>
  );
};
```


# File: features/future/FuturePage.tsx

```tsx
import '../../styles/lazy/future.css';
import { SilkSegmentedTabs } from '../../components/silk/SilkSegmentedTabs';
import { useEffect, useRef, useState } from 'react';
import type { DiaryEntry, Principle } from '../../types';
import type { ActionDraftContext, PracticeReflectionContext } from '../../types/future';
import type { Direction } from '../../types/futureDirection';
import type { MobileMainTab } from '../mobile/types';
import { useFuture } from '../../hooks/useFuture';
import {
  saveDirection,
  deleteDirection,
  setDirectionStatus,
  completeCurrentStep,
  adjustCurrentStep,
  recordAdvance,
  recordObstacle,
} from '../../services/futureRepository';
import { DirectionDetails } from './DirectionDetails';
import { ProgressCard } from './ProgressCard';
import { DirectionCard } from './DirectionCard';
import { FutureEditor, type Editor } from './FutureEditor';
import { futureCopy } from './futureCopy';

interface FuturePageProps {
  language?: 'zh' | 'en';
  archiveMode?: boolean;
  entries: DiaryEntry[];
  onSelectEntry: (entry: DiaryEntry) => void;
  onNavigateModule?: (tab: MobileMainTab) => void;
  onReflectInPast?: (context: PracticeReflectionContext) => void;
  initialGoalId?: string;
  initialActionContext?: ActionDraftContext | null;
  principles?: Principle[];
}
export function FuturePage({
  language = 'zh',
  archiveMode = false,
  initialGoalId,
  initialActionContext,
  onReflectInPast,
}: FuturePageProps) {
  const { state, ready, error, refresh, protectedVault } = useFuture();
  const c = futureCopy[language];
  const [view, setView] = useState<'direction' | 'progress'>('direction');
  const initialized = useRef(false);
  const [pendingStep, setPendingStep] = useState<string | null>(null);
  useEffect(() => {
    if (!ready || initialized.current) return;
    initialized.current = true;
    if (!archiveMode && state.directions.some((d) => d.status === 'active' && d.currentStep?.text))
      setView('progress');
  }, [ready, archiveMode, state.directions]);
  const progress = state.directions.filter(
    (d) => d.status === 'active' && (d.currentStep?.text || d.id === pendingStep),
  );
  const [archived, setArchived] = useState(archiveMode);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = state.directions.find((d) => d.id === selectedId);
  const visible = state.directions.filter((d) =>
    archived ? d.status !== 'active' : d.status === 'active',
  );
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const handoff = useRef('');
  useEffect(() => {
    if (!initialActionContext || handoff.current === JSON.stringify(initialActionContext)) return;
    handoff.current = JSON.stringify(initialActionContext);
    setEditor({ kind: 'direction', context: initialActionContext });
  }, [initialActionContext]);
  useEffect(() => {
    const direction = state.directions.find((d) => d.id === initialGoalId);
    if (direction) setArchived(direction.status !== 'active');
  }, [initialGoalId, state.directions]);
  const run = async (task: () => Promise<unknown>) => {
    if (saving.current) return false;
    saving.current = true;
    setBusy(true);
    setNotice('');
    try {
      await task();
      await refresh();
      return true;
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : c.failed);
      return false;
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };
  const submit = async (data: FormData) => {
    if (!editor) return false;
    const text = String(data.get('text') ?? '').trim();
    return run(async () => {
      if (editor.kind === 'direction') {
        await saveDirection(
          {
            id: editor.direction?.id,
            title: text,
            why: String(data.get('why') ?? ''),
            aiVisibility: data.get('private') === 'private' ? 'private' : 'allowed',
            nextStep: String(data.get('nextStep') ?? ''),
            sourceEntryIds: editor.context
              ? [
                  ...new Set(
                    [
                      editor.context.sourceEntryId,
                      ...(editor.context.evidenceEntryIds ?? []),
                    ].filter((id): id is string => !!id),
                  ),
                ]
              : editor.direction?.sourceEntryIds,
          },
          editor.direction?.updatedAt,
        );
      } else if (editor.kind === 'step') await adjustCurrentStep(editor.direction.id, text);
      else if (editor.kind === 'advance') await recordAdvance(editor.direction.id, text);
      else await recordObstacle(editor.direction.id, text);
    });
  };
  const open = (kind: Editor['kind'], direction?: Direction) => {
    setNotice('');
    setEditor({ kind, direction } as Editor);
  };
  if (protectedVault)
    return (
      <section className="future-page">
        <p role="status">{c.locked}</p>
      </section>
    );
  return (
    <section className="future-page" aria-label={c.heading}>
      <header className="future-header">
        <SilkSegmentedTabs<'direction' | 'progress'>
          label={c.heading}
          tabs={[
            { id: 'direction', label: c.title },
            { id: 'progress', label: c.progress },
          ]}
          value={view}
          onChange={setView}
        />
        <button disabled={!ready || busy} onClick={() => open('direction')}>
          {c.create}
        </button>
      </header>
      {!ready && <p role="status">{error || c.loading}</p>}
      {error && <button onClick={() => void refresh()}>{c.retry}</button>}
      {notice && <p role="alert">{notice}</p>}
      {view === 'direction' && (
        <div className="future-status-filter" role="group" aria-label={c.status}>
          <button aria-pressed={!archived} onClick={() => setArchived(false)}>
            {c.active}
          </button>
          <button aria-pressed={archived} onClick={() => setArchived(true)}>
            {c.archived}
          </button>
        </div>
      )}
      {view === 'direction' && visible.length > 0 && (
        <section aria-label={archived ? c.archived : c.title}>
          <div className="future-directions">
            {visible.map((direction) => (
              <DirectionCard
                key={direction.id}
                direction={direction}
                language={language}
                busy={busy}
                open={() => setSelectedId(direction.id)}
                edit={() => open('direction', direction)}
                changeStatus={(status) => void run(() => setDirectionStatus(direction.id, status))}
                remove={() => {
                  if (window.confirm(c.deleteConfirm))
                    void run(() => deleteDirection(direction.id));
                }}
              />
            ))}
          </div>
        </section>
      )}
      {view === 'progress' && progress.length > 0 && (
        <section aria-label={c.progress}>
          <div className="future-progress">
            {progress.map((direction) => (
              <ProgressCard
                key={direction.id}
                direction={direction}
                language={language}
                busy={busy}
                events={state.events.filter((e) => e.directionId === direction.id)}
                open={() => setSelectedId(direction.id)}
                complete={async () => {
                  setPendingStep(direction.id);
                  const ok = await run(() => completeCurrentStep(direction.id));
                  if (!ok) setPendingStep(null);
                  return ok;
                }}
                dismiss={() => setPendingStep(null)}
                save={(kind, text) =>
                  run(() =>
                    kind === 'step'
                      ? adjustCurrentStep(direction.id, text)
                      : kind === 'advance'
                        ? recordAdvance(direction.id, text)
                        : recordObstacle(direction.id, text),
                  )
                }
              />
            ))}
          </div>
        </section>
      )}
      {ready && view === 'progress' && !progress.length && (
        <div className="future-empty">
          <button
            onClick={() => {
              setArchived(false);
              setView('direction');
            }}
          >
            {c.goDirection}
          </button>
        </div>
      )}
      {ready && view === 'direction' && !visible.length && (
        <div className="future-empty">{archived ? c.emptyArchive : null}</div>
      )}
      {selected && (
        <DirectionDetails
          key={selected.id}
          notice={notice}
          direction={selected}
          language={language}
          busy={busy}
          events={state.events.filter((e) => e.directionId === selected.id)}
          save={async (text) => {
            const ok = await run(() => adjustCurrentStep(selected.id, text));
            if (ok) {
              setView('progress');
              setSelectedId(null);
            }
            return ok;
          }}
          close={() => {
            if (!saving.current) setSelectedId(null);
          }}
          onReflectInPast={onReflectInPast}
        />
      )}
      {editor && (
        <FutureEditor
          key={`${editor.kind}:${editor.direction?.id ?? 'new'}`}
          editor={editor}
          language={language}
          busy={busy}
          notice={notice}
          submit={submit}
          close={() => setEditor(null)}
        />
      )}
    </section>
  );
}
```


# File: features/avatar/components/AvatarChatRuntime.tsx

```tsx
import { resolveGuidanceBudget } from '../../../services/avatarGuidancePolicy';
import {
  retrieveAvatarGuidanceContext,
  getFocusText,
  resolveAvatarQueryScope,
} from '../state/avatarGuidanceContext';


import { readAvatarModel } from '../api/avatarModel';




import React from 'react';
import {
  buildGuidanceSources,
} from '../../../services/avatarGuidance';






import {
  type AvatarOntologySnapshot,
} from '../../../services/avatarOntologyStore';


import { AvatarChatSurface } from './AvatarChatSurface';
import type { AvatarChatPageProps } from './avatarChatPageTypes';
import { useAvatarChatState } from './useAvatarChatState';
import { useAvatarChatActions } from './useAvatarChatActions';
import { AvatarMemoryPanel } from './AvatarMemoryPanel';
export function AvatarChatRuntime(props: AvatarChatPageProps & { initialGraph: AvatarOntologySnapshot }) {
  const model = useAvatarChatState(props);
  const chatActions = useAvatarChatActions(model);
  const { draft, setDraft, pastEntries, principles, actions, future, onNavigateModule, sending, mobileShell, onBack, onRouteChange, onSend, showToast, launchContext, onSelectEntry, t, liveGraph, buildUserTextMessage, sessionId, input, setInput, chatPending, streamDraft, expandedScope, setExpandedScope, smallWindow, setSmallWindow, excludedSources, setExcludedSources, libraryView, setLibraryView, chatError, setChatError, semanticRecallEnabled, setSemanticRecallEnabled, semanticRecallStatus, setSemanticRecallStatus, reliabilityTask, chatController, semanticController, failedChat, general, refreshAvatarKnowledge, guidanceSources, inputRef, chatListRef, preview, setPreview, understanding, setUnderstanding, generating, storedMessages, messages, userMessages, chatViewport, validRecallMemories, liveInsight, references } = model;
  const { formUnderstanding, continueRecall, finish, sendMessage, memoryCapture, reviseMemory, requestReply } = chatActions;

  return (
    <>
      <AvatarMemoryPanel model={model} chatActions={chatActions} />
      <AvatarChatSurface
        hasLocalModel={Boolean(readAvatarModel())}
        sourceReview={
          libraryView === 'chat' && (
            <details className="avatar-message-references">
              <summary>{t('本次携带资料快检', 'Review request sources')}</summary>
              <p>
                {t(
                  '资料将发往当前配置的服务商，发出后中止无法撤回。取消勾选可从本次请求中剔除来源。',
                  'Data is sent to the configured provider. Aborting cannot retract data already sent. Uncheck a source to exclude it.',
                )}
              </p>
              <label>
                <input
                  type="checkbox"
                  checked={smallWindow}
                  onChange={(event) => setSmallWindow(event.target.checked)}
                />
                {t('小窗口模型：最多参考两条', 'Small context model: up to two sources')}
              </label>
              {retrieveAvatarGuidanceContext(
                [
                  ...messages,
                  ...(input.trim()
                    ? [
                        buildUserTextMessage(input, {
                          id: 'preview-query',
                          createdAt: new Date().toISOString(),
                        }),
                      ]
                    : []),
                ],
                buildGuidanceSources({
                  entries: pastEntries,
                  principles,
                  actions,
                  future,
                  graph: liveGraph,
                  includeExpiredHistory:
                    ['recall', 'review'].includes(launchContext.mode) &&
                    resolveGuidanceBudget(
                      input.trim() || resolveAvatarQueryScope(messages).scopedQuestion,
                      { mode: launchContext.mode, expanded: expandedScope },
                    ).scopeTier === 'expanded',
                }),
                launchContext,
                [],
                { expanded: expandedScope, smallWindow },
              ).sources.map((source) => (
                <label key={source.id} style={{ display: 'block' }}>
                  <input
                    type="checkbox"
                    checked={!excludedSources.includes(source.id)}
                    onChange={(event) =>
                      setExcludedSources((ids) =>
                        event.target.checked
                          ? ids.filter((id) => id !== source.id)
                          : [...ids, source.id],
                      )
                    }
                  />
                  {source.kind} · {source.text}
                </label>
              ))}
              <button type="button" disabled={!input.trim() || chatPending} onClick={sendMessage}>
                {t('确认资料并发送', 'Confirm sources and send')}
              </button>
              <button
                type="button"
                disabled={
                  launchContext.mode === 'capture' ||
                  chatPending ||
                  !messages.some((message) => message.role === 'user')
                }
                onClick={() => {
                  setExpandedScope(true);
                  void requestReply(messages, true);
                }}
              >
                {t('扩大范围重新参考', 'Expand scope and retry')}
              </button>
            </details>
          )
        }
        pastEntries={pastEntries}
        graph={liveGraph}
        onReviseMemory={reviseMemory}
        candidateSummary={memoryCapture.companionSummary}
        chatError={chatError}
        semanticRecallEnabled={semanticRecallEnabled}
        semanticRecallStatus={semanticRecallStatus}
        onToggleSemanticRecall={(enabled) => {
          if (!enabled) semanticController.current?.abort();
          setSemanticRecallEnabled(enabled);
          localStorage.setItem('vector-semantic-recall-enabled', String(enabled));
          setSemanticRecallStatus('idle');
        }}
        chatListRef={chatListRef}
        hiddenMessageCount={chatViewport.hiddenMessageCount}
        chatPending={chatPending}
        companionSaving={memoryCapture.memorySaving}
        general={general}
        generating={generating || memoryCapture.generatingMemory}
        input={input}
        inputRef={inputRef}
        launchContext={launchContext}
        focusedObjectText={getFocusText(guidanceSources, launchContext)}
        libraryView={libraryView}
        memoryFacets={
          memoryCapture.extractedFacets ??
          memoryCapture.inferMemoryFacets(
            memoryCapture.companionSummary ?? {
              text: '',
              mood_tags: [],
              event_tags: [],
              record_time: '',
              display_time: '',
              is_sparse: false,
            },
          )
        }
        memoryNature={memoryCapture.memoryNature}
        candidateKind={memoryCapture.candidateKind}
        candidateCategory={memoryCapture.candidateCategory}
        candidateSourceCount={memoryCapture.candidateSources.length}
        candidateSourceRefs={memoryCapture.candidateSources}
        candidatePosition={memoryCapture.candidatePosition}
        candidateTotal={memoryCapture.candidateTotal}
        draft={draft}
        replacementStatement={memoryCapture.replacementStatement}
        visibleMessages={chatViewport.visibleMessages}
        mobileShell={mobileShell}
        onAddMemory={() => {
          setLibraryView('chat');
          inputRef.current?.focus();
          memoryCapture.addMemory();
        }}
        onBack={onBack}
        onChangeInput={setInput}
        onConfirmMemory={memoryCapture.confirmMemory}
        onDismissMemory={memoryCapture.dismissMemory}
        onEditTags={() => {
          if (preview)
            setDraft((current) => ({
              ...current,
              mood_tags: preview.mood_tags,
              event_tags: preview.event_tags,
            }));
          onRouteChange('tags');
        }}
        onGenerateMemory={() => {
          void memoryCapture.generateCompanionSummary(storedMessages);
        }}
        onMemoryTextChange={(text) =>
          memoryCapture.companionSummary &&
          memoryCapture.setCompanionSummary({ ...memoryCapture.companionSummary, text })
        }
        onSetLibraryView={setLibraryView}
        onOpenSettings={() => onRouteChange('avatar-settings')}
        onOpenFuture={() => onNavigateModule?.('future')}
        onShowEarlierMessages={chatViewport.showEarlier}
        onJumpToLatest={chatViewport.jumpToLatest}
        onRefreshKnowledge={refreshAvatarKnowledge}
        onRetry={() => {
          if (failedChat.current) void requestReply(failedChat.current);
        }}
        onStopGeneration={() => chatController.current?.abort()}
        streamDraft={streamDraft}
        onSelectEntry={onSelectEntry}
        onSend={sendMessage}
        onSendPreview={(payload) => void onSend(payload, sessionId)}
        onSetPreview={setPreview}
        onSubmitModeAction={() => {
          if (launchContext.mode === 'capture') void finish();
          else if (launchContext.mode === 'recall') continueRecall();
          else formUnderstanding();
        }}
        preview={preview}
        sending={sending}
        setChatError={setChatError}
        showToast={showToast}
        showJumpToLatest={chatViewport.showJumpToLatest}
        userMessageCount={userMessages.length}
        validRecallMemories={validRecallMemories}
        liveInsight={liveInsight}
        reliabilityTask={reliabilityTask}
        onOpenDraft={() => onNavigateModule?.('now')}
      />
    </>
  );
}
```


# File: features/avatar/components/AvatarModelSettings.tsx

```tsx
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { SilkButton } from '../../../components/silk/SilkButton';
import {
  readAvatarModel,
  readAvatarModelPreference,
  readAvatarModelRememberPreference,
  saveAvatarModel,
  modelError,
  type AvatarModelConfig,
} from '../api/avatarModel';
import './avatarModelSettings.css';
import { modelOptionsFor, preferredModelFor } from './avatarModelOptions';
import { presets, normalizeModelName, normalizeApiKey } from './avatarModelPresets';
type ModelEndpoint = NonNullable<AvatarModelConfig['endpoint']>;
const customPresetIndex = presets.length - 1;
export function AvatarModelSettings({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: () => void;
}) {
  type FieldKey = 'baseUrl' | 'apiKey' | 'model';
  type FieldErrors = Partial<Record<FieldKey, string>>;
  const dialog = useRef<HTMLDialogElement>(null);
  const controller = useRef<AbortController | null>(null);
  const lastDiscovery = useRef('');
  const baseUrlRef = useRef<HTMLInputElement>(null);
  const apiKeyRef = useRef<HTMLInputElement>(null);
  const modelRef = useRef<HTMLInputElement | HTMLSelectElement>(null);
  const advancedToggleRef = useRef<HTMLButtonElement>(null);
  const savedConfig = readAvatarModel();
  const savedPreference = readAvatarModelPreference();
  const [config, setConfig] = useState<AvatarModelConfig>(
    () => savedConfig || { ...(savedPreference || presets[0]), apiKey: '' },
  );
  // A saved, unfamiliar model must not hide the provider's model picker. Keep
  // it as one selectable option until account discovery can replace it.
  const [manualModel, setManualModel] = useState(() =>
    Boolean(savedConfig && !presets.some((p) => p.baseUrl === savedConfig.baseUrl)),
  );
  const providerDrafts = useRef(new Map<string, AvatarModelConfig>());
  const [models, setModels] = useState<string[]>([]);
  const [showKey, setShowKey] = useState(false);
  const [rememberKey, setRememberKey] = useState(readAvatarModelRememberPreference);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [preset, setPreset] = useState(() =>
    presets.findIndex((p) => p.baseUrl === config.baseUrl),
  );
  const currentPreset = preset < 0 ? customPresetIndex : preset;
  const isCustom = currentPreset === customPresetIndex;
  useEffect(() => {
    dialog.current?.showModal();
    return () => {
      controller.current?.abort();
      controller.current = null;
    };
  }, []);
  const focusFirstError = useCallback((errors: FieldErrors) => {
    const first = (['baseUrl', 'apiKey', 'model'] as FieldKey[]).find((field) => errors[field]);
    const refs = { baseUrl: baseUrlRef, apiKey: apiKeyRef, model: modelRef };
    if (!first) return;
    window.setTimeout(() => {
      const field = refs[first].current;
      // Disabled preset endpoints focus the disclosure instead.
      (field && !field.disabled ? field : advancedToggleRef.current)?.focus();
    }, 0);
  }, []);
  useEffect(() => {
    if (!busy && Object.keys(fieldErrors).length) focusFirstError(fieldErrors);
  }, [busy, fieldErrors, focusFirstError]);
  const change = (patch: Partial<AvatarModelConfig>) => {
    if (patch.baseUrl !== undefined || patch.apiKey !== undefined) {
      setModels([]);
      lastDiscovery.current = '';
    }
    setConfig((c) => ({ ...c, ...patch }));
    setStatus('');
    setError('');
    setFieldErrors((current) => {
      const next = { ...current };
      (Object.keys(patch) as FieldKey[]).forEach((key) => delete next[key]);
      return next;
    });
  };
  const endpointFor = (model: string, baseUrl: string): ModelEndpoint => {
    const presetForAddress = presets.find((p) => p.baseUrl === baseUrl);
    const option = presetForAddress?.models.find((item) => item.id === model);
    if (option && !manualModel && !isCustom) return option.endpoint || 'chat';
    return config.endpoint || presetForAddress?.endpoint || 'chat';
  };
  const normalized = () => {
    const baseUrl = config.baseUrl.trim().replace(/\/$/, '');
    const presetForAddress = presets.find((p) => p.baseUrl === baseUrl);
    const model = normalizeModelName(
      (
        config.model.trim() ||
        (!manualModel && !isCustom ? presetForAddress?.model : '') ||
        ''
      ).trim(),
      [...(presetForAddress?.models.map((item) => item.id) || []), ...models],
      baseUrl === presets[3].baseUrl,
    );
    return {
      baseUrl,
      model,
      apiKey: normalizeApiKey(config.apiKey),
      endpoint: endpointFor(model, baseUrl),
    };
  };
  const validate = (listing = false) => {
    const c = normalized();
    const errors: FieldErrors = {};
    if (!c.baseUrl) {
      errors.baseUrl = '接口地址不能为空。';
    } else {
      try {
        const u = new URL(c.baseUrl);
        if (u.protocol !== 'https:' || u.username || u.password || u.search || u.hash)
          errors.baseUrl = '接口地址必须是干净的 HTTPS 地址，例如 https://api.openai.com/v1。';
      } catch {
        errors.baseUrl = '接口地址格式不正确，请填写 HTTPS 地址。';
      }
    }
    if (!c.apiKey) errors.apiKey = '请填写 API Key。';
    else if (/[\r\n]/.test(c.apiKey)) errors.apiKey = 'API Key 不能包含换行。';
    if (!listing && !c.model) errors.model = '请填写服务商提供的模型名称。';
    else if (!listing && /\s/.test(c.model)) {
      errors.model = c.baseUrl.includes('generativelanguage.googleapis.com')
        ? '暂未识别这个模型名称，请选择列表中的模型。'
        : '暂未识别这个名称，请识别模型后从列表选择，或粘贴服务商的模型名称。';
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length) {
      setShowAdvanced(true);
      setError('请先修正红色标记的内容。');
      focusFirstError(errors);
      return null;
    }
    return c;
  };
  const applyServerError = (code: string) => {
    const errors: FieldErrors = {};
    if (code === 'model_auth_failed')
      errors.apiKey = 'API Key 无效、已过期，或没有调用这个模型的权限。';
    if (code === 'model_not_found') {
      errors.model = modelError(code);
    }
    if (code === 'invalid_model_config' || code === 'model_endpoint_not_found') {
      errors.baseUrl = modelError(code);
      setShowAdvanced(true);
    }
    if (Object.keys(errors).length) setShowAdvanced(true);
    setFieldErrors(errors);
    focusFirstError(errors);
  };
  const modelErrorForCurrentConfig = (code: string, listing = false) => {
    if (listing) {
      return `${modelError(code)} 未能读取此 Key 的模型列表；你仍可从下方兼容模型中选择后验证。`;
    }
    return modelError(code);
  };

  const requestModel = async (listing = false) => {
    const value = validate(listing);
    if (!value || controller.current) return null;
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true);
    setError('');
    setStatus('');
    const timeout = setTimeout(() => abort.abort(), 25000);
    try {
      const response = await fetch(`/api/v1/avatar/model/${listing ? 'list' : 'test'}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modelConfig: value }),
        signal: abort.signal,
      });
      const result = await response.json();
      if (controller.current !== abort) return null;
      if (!response.ok || (listing ? !Array.isArray(result.models) : !result.ok)) {
        const code = result.error || 'model_unavailable';
        applyServerError(code);
        setError(modelErrorForCurrentConfig(code, listing));
        return null;
      }
      if (listing) {
        const available = result.models.filter(
          (model: unknown): model is string => typeof model === 'string',
        );
        const matched = normalizeModelName(
          value.model,
          available,
          value.baseUrl === presets[3].baseUrl,
        );
        const nextModel =
          manualModel && !available.includes(matched)
            ? value.model
            : preferredModelFor(available, currentPreset, matched);
        const nextEndpoint =
          presets[currentPreset]?.models.find((item) => item.id === nextModel)?.endpoint ||
          value.endpoint ||
          'chat';
        setConfig((c) => ({ ...c, model: nextModel, endpoint: nextEndpoint }));
        setModels(available);
        lastDiscovery.current = JSON.stringify([value.baseUrl, value.apiKey]);
        if (available.includes(nextModel)) setManualModel(false);
        setStatus(
          available.length
            ? manualModel && !available.includes(nextModel)
              ? '列表中没有匹配的模型，请选择其他模型或保留输入后验证。'
              : `已识别 ${available.length} 个模型，已选择 ${nextModel}。调用权限和额度将在保存时验证。`
            : '接口没有返回模型列表，你仍可选择常用模型或自行输入。',
        );
      } else {
        setConfig((c) => ({ ...c, model: value.model, endpoint: value.endpoint }));
        setStatus('连接成功，已保存为分身对话模型。');
      }
      return value;
    } catch (e) {
      if (controller.current !== abort) return null;
      const code = abort.signal.aborted
        ? 'model_timeout'
        : e instanceof TypeError
          ? 'model_network_failed'
          : e instanceof Error
            ? e.message
            : 'model_unavailable';
      applyServerError(code);
      setError(modelErrorForCurrentConfig(code, listing));
      return null;
    } finally {
      clearTimeout(timeout);
      if (controller.current === abort) {
        setBusy(false);
        controller.current = null;
      }
    }
  };
  const save = (value: AvatarModelConfig | null) => {
    try {
      saveAvatarModel(value, rememberKey);
      onSaved();
      onClose();
    } catch {
      setError('浏览器无法保存会话配置，请检查存储权限后重试。');
    }
  };
  const testAndSave = async () => {
    const value = await requestModel(false);
    if (value) save(value);
  };
  const currentConfig = normalized();
  const isGemini = currentConfig.baseUrl.includes('generativelanguage.googleapis.com');
  const modelOptions = modelOptionsFor(currentPreset, models, currentConfig.model);
  // Built-in providers always retain a picker, even when discovery fails or a
  // previously saved model is no longer among our presets.
  const canChoosePresetModel = !isCustom && !manualModel;
  const discoverOnBlur = (event: React.FocusEvent<HTMLInputElement>) => {
    // Discovery must not disable the remember checkbox during its click.
    if ((event.relatedTarget as HTMLElement | null)?.closest('button, input, select, textarea, a'))
      return;
    const value = normalized();
    if (
      value.apiKey &&
      value.baseUrl &&
      !busy &&
      lastDiscovery.current !== JSON.stringify([value.baseUrl, value.apiKey])
    ) {
      void requestModel(true);
    }
  };
  const selectProvider = (index: number) => {
    providerDrafts.current.set(presets[currentPreset].name, { ...config });
    const next = presets[index];
    const draft = providerDrafts.current.get(next.name);
    setPreset(index);
    change(
      draft || {
        baseUrl: next.baseUrl,
        model: next.model,
        endpoint: next.endpoint || 'chat',
        apiKey: '',
      },
    );
    setManualModel(Boolean(index === customPresetIndex));
    if (index === customPresetIndex) setShowAdvanced(true);
    setShowKey(false);
    setFieldErrors({});
  };
  return (
    <dialog
      ref={dialog}
      className="avatar-model-dialog"
      aria-labelledby="avatar-model-title"
      onCancel={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void testAndSave();
        }}
        noValidate
      >
        <header>
          <button
            type="button"
            className="avatar-model-dialog__back"
            aria-label="返回分身"
            onClick={onClose}
          >
            <ArrowLeft aria-hidden="true" />
          </button>
          <h2 id="avatar-model-title">模型配置</h2>
        </header>
        <div className="avatar-model-field">
          <label htmlFor="avatar-provider">服务商</label>
          <select
            id="avatar-provider"
            disabled={busy}
            value={currentPreset}
            onChange={(e) => selectProvider(Number(e.target.value))}
          >
            {presets.map((p, i) => (
              <option key={p.name} value={i}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <p className="avatar-model-hint">
          {savedConfig
            ? '连接已配置，可直接返回分身对话。'
            : '选择服务商后，在高级设置中连接你的账号。'}
        </p>
        <p className="avatar-model-hint" role="note">
          你确认发送的内容会交给所选模型服务商处理。撤销授权或删除本地记录会阻止后续发送，但无法撤回此前已发送的数据；服务商的保留期限以其政策为准。
        </p>
        <button
          ref={advancedToggleRef}
          type="button"
          className="avatar-model-advanced-toggle"
          aria-expanded={showAdvanced}
          aria-controls="avatar-advanced-panel"
          onClick={() => setShowAdvanced((v) => !v)}
        >
          {showAdvanced ? '收起高级设置' : '高级设置（可选）'}
        </button>
        {showAdvanced && (
          <div id="avatar-advanced-panel" className="avatar-model-advanced-panel">
            <div
              className={`avatar-model-field ${fieldErrors.apiKey ? 'avatar-model-field--error' : ''}`}
            >
              <div className="avatar-model-label-row">
                <label htmlFor="avatar-api-key">API Key</label>
                {presets[currentPreset].keyUrl && (
                  <a href={presets[currentPreset].keyUrl} target="_blank" rel="noreferrer">
                    获取 Key ↗
                  </a>
                )}
              </div>
              {presets[currentPreset].keyHint && (
                <p className="avatar-model-required-hint" role="note">
                  {presets[currentPreset].keyHint}
                </p>
              )}
              <div className="avatar-model-key">
                <input
                  ref={apiKeyRef}
                  required
                  disabled={busy}
                  id="avatar-api-key"
                  type={showKey ? 'text' : 'password'}
                  autoComplete="off"
                  spellCheck={false}
                  autoCapitalize="none"
                  autoCorrect="off"
                  value={config.apiKey}
                  aria-invalid={Boolean(fieldErrors.apiKey)}
                  aria-describedby={fieldErrors.apiKey ? 'avatar-api-key-error' : undefined}
                  placeholder={`粘贴 ${isCustom ? '服务商' : presets[currentPreset].name} API Key`}
                  onChange={(e) => change({ apiKey: normalizeApiKey(e.target.value) })}
                  onBlur={discoverOnBlur}
                />
                <button type="button" aria-pressed={showKey} onClick={() => setShowKey(!showKey)}>
                  {showKey ? '隐藏' : '显示'}
                </button>
              </div>
              <label className="avatar-model-remember">
                <input
                  id="avatar-remember-key"
                  type="checkbox"
                  disabled={busy}
                  checked={rememberKey}
                  onChange={(e) => setRememberKey(e.target.checked)}
                />
                <span>在此设备浏览器中记住 API Key，下次自动使用</span>
              </label>
              <small className="avatar-model-hint">
                默认在此设备保存已验证的连接。关闭后仍会保留服务商和模型，Key
                仅保留到本次浏览器会话结束。
              </small>
              {fieldErrors.apiKey && (
                <small id="avatar-api-key-error" className="avatar-model-error">
                  {fieldErrors.apiKey}
                </small>
              )}
            </div>
            {(!isCustom || models.length > 0) && (
              <div className="avatar-model-label-row" role="group" aria-label="模型填写方式">
                <button
                  type="button"
                  disabled={busy}
                  hidden={!manualModel}
                  aria-pressed={!manualModel}
                  onClick={() => {
                    setManualModel(false);
                    if (manualModel || !config.model.trim()) {
                      const next = presets[currentPreset];
                      const model = preferredModelFor(models, currentPreset, next.model);
                      const option = next.models.find((item) => item.id === model);
                      change({ model, endpoint: option?.endpoint || 'chat' });
                    }
                  }}
                >
                  推荐
                </button>
                <button
                  type="button"
                  disabled={busy}
                  hidden={manualModel}
                  aria-pressed={manualModel}
                  onClick={() => {
                    setManualModel(true);
                    window.setTimeout(() => modelRef.current?.focus(), 0);
                  }}
                >
                  手动输入
                </button>
              </div>
            )}
            {canChoosePresetModel && (
              <div
                className={`avatar-model-field ${fieldErrors.model ? 'avatar-model-field--error' : ''}`}
              >
                <div className="avatar-model-label-row">
                  <label htmlFor="avatar-model-choice">模型</label>
                  <button
                    type="button"
                    disabled={busy || !config.apiKey.trim()}
                    onClick={() => void requestModel(true)}
                  >
                    {busy ? '识别中…' : '识别可用模型'}
                  </button>
                </div>
                <select
                  ref={modelRef as React.RefObject<HTMLSelectElement>}
                  disabled={busy}
                  id="avatar-model-choice"
                  value={currentConfig.model}
                  aria-invalid={Boolean(fieldErrors.model)}
                  aria-describedby={fieldErrors.model ? 'avatar-model-choice-error' : undefined}
                  onChange={(e) => {
                    const nextModel = e.target.value;
                    const option = modelOptions.find((item) => item.id === nextModel);
                    change({ model: nextModel, endpoint: option?.endpoint || 'chat' });
                  }}
                >
                  {modelOptions.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
                {fieldErrors.model && (
                  <small id="avatar-model-choice-error" className="avatar-model-error">
                    {fieldErrors.model}
                  </small>
                )}
              </div>
            )}
            {!canChoosePresetModel && (
              <div
                className={`avatar-model-field ${fieldErrors.model ? 'avatar-model-field--error' : ''}`}
              >
                <div className="avatar-model-label-row">
                  <label htmlFor="avatar-model-id">模型名称</label>
                  <button
                    type="button"
                    disabled={busy || !config.apiKey.trim() || !config.baseUrl.trim()}
                    onClick={() => void requestModel(true)}
                  >
                    识别可用模型
                  </button>
                </div>
                <input
                  ref={modelRef as React.RefObject<HTMLInputElement>}
                  id="avatar-model-id"
                  disabled={busy}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={config.model}
                  placeholder={isGemini ? '例如 Gemini 2.5 Flash' : '输入或粘贴模型名称'}
                  aria-invalid={Boolean(fieldErrors.model)}
                  aria-describedby={fieldErrors.model ? 'avatar-model-id-error' : undefined}
                  onChange={(e) => {
                    change({ model: e.target.value });
                  }}
                />
                {isGemini && <small>大小写、空格会自动整理，也可以直接识别后选择。</small>}
                {fieldErrors.model && (
                  <small id="avatar-model-id-error" className="avatar-model-error">
                    {fieldErrors.model}
                  </small>
                )}
              </div>
            )}
            {!isCustom && (
              <div className="avatar-model-field">
                <small>
                  内置服务商的地址已自动配置。需要兼容接口或第三方地址时，再在这里修改。
                </small>
              </div>
            )}
            {(manualModel || isCustom) && (
              <label className="avatar-model-field">
                接口协议
                <select
                  disabled={busy}
                  value={config.endpoint || 'chat'}
                  onChange={(e) => change({ endpoint: e.target.value as ModelEndpoint })}
                >
                  <option value="chat">Chat Completions</option>
                  <option value="responses">Responses</option>
                </select>
              </label>
            )}
            <div
              className={`avatar-model-field ${fieldErrors.baseUrl ? 'avatar-model-field--error' : ''}`}
            >
              <label htmlFor="avatar-base-url">API 地址</label>
              <input
                ref={baseUrlRef}
                id="avatar-base-url"
                type="url"
                disabled={busy || !isCustom}
                value={config.baseUrl}
                placeholder="https://api.example.com/v1"
                aria-invalid={Boolean(fieldErrors.baseUrl)}
                aria-describedby={
                  fieldErrors.baseUrl ? 'avatar-base-url-error' : 'avatar-base-url-help'
                }
                onChange={(e) => {
                  setPreset(customPresetIndex);
                  change({ baseUrl: e.target.value });
                }}
              />
              {fieldErrors.baseUrl ? (
                <small id="avatar-base-url-error" className="avatar-model-error">
                  {fieldErrors.baseUrl}
                </small>
              ) : (
                <small id="avatar-base-url-help">
                  内置服务商的 API 地址自动配置。只有代理、第三方或自定义兼容接口需要改。
                </small>
              )}
            </div>
          </div>
        )}
        {error && (
          <p role="alert" className="avatar-model-alert">
            {error}
          </p>
        )}
        {status && <p role="status">{status}</p>}
        <footer>
          <SilkButton type="submit" disabled={busy} className="avatar-model-primary">
            {busy ? '正在验证…' : '验证并保存'}
          </SilkButton>
        </footer>
        {savedConfig && (
          <button type="button" disabled={busy} onClick={() => save(null)}>
            清除已保存的 API 配置
          </button>
        )}
      </form>
    </dialog>
  );
}
```


# File: components/silk/silk.css

```css
.silk-button{min-height:var(--control-h);display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:0 16px;border-radius:var(--radius-control);font:500 var(--text-body)/1 var(--font-sans);cursor:pointer;transition:background var(--dur-base) var(--ease-silk),box-shadow var(--dur-base) var(--ease-silk)}
.silk-button:focus-visible,.silk-tabs__tab:focus-visible{outline:2px solid var(--line-focus);outline-offset:2px}
.silk-button--primary{color:var(--ink-1);background:linear-gradient(180deg,var(--accent-silk-top),var(--accent-silk-bottom));border:1px solid var(--accent-silk-border);box-shadow:inset 0 1px 0 rgba(255,255,255,.72),var(--shadow-btn-silk)}
.silk-button--primary:hover{background:linear-gradient(180deg,var(--accent-silk-hover-top),var(--accent-silk-hover-bottom))}
.silk-button--secondary{color:var(--ink-1);background:var(--surface-island);border:1px solid var(--line-control)}
.silk-button--ghost{color:var(--ink-2);background:transparent;border:1px solid transparent}
.silk-button--ghost:hover{background:var(--state-hover)}
.silk-button--danger{color:var(--danger-ink);background:var(--danger-bg);border:1px solid var(--danger-border)}
.silk-button:disabled{color:var(--state-disabled-ink);background:var(--state-disabled-bg);border-color:transparent;box-shadow:none;cursor:not-allowed}
.silk-tabs{display:inline-flex;gap:3px;padding:3px;border:1px solid var(--line-subtle);border-radius:var(--radius-track);background:rgba(236,240,248,.82)}
.silk-tabs__tab{min-height:30px;padding:0 14px;border:0;border-radius:7px;color:var(--ink-2);background:transparent;cursor:pointer}
.silk-tabs__tab--active{color:var(--ink-1);background:var(--surface-island);box-shadow:0 2px 6px -1px rgba(164,182,206,.28)}
.silk-focus-island{padding:20px 22px;border:1px solid var(--line-island);border-radius:var(--radius-card);background:var(--surface-island)}
.silk-focus-island:focus-within{border-color:var(--line-focus);box-shadow:0 0 0 3px var(--state-focus-ring)}
.silk-focus-island :is(input,textarea){border:0!important;outline:0!important;box-shadow:none!important;resize:none}
.silk-modal-backdrop{position:fixed;inset:0;z-index:1000;display:grid;place-items:center;padding:16px;background:rgba(232,238,247,.56);backdrop-filter:blur(10px)}
.silk-modal{width:min(100%,var(--col-modal));max-height:calc(100dvh - 32px);overflow:auto;padding:24px;border:1px solid var(--line-island);border-radius:16px;background:var(--surface-island);box-shadow:var(--shadow-float)}
.silk-modal h2{margin:0 0 16px;font-size:var(--text-h2);color:var(--ink-1)}
.silk-toast{position:fixed;z-index:1100;top:24px;left:50%;transform:translateX(-50%);padding:10px 18px;border:1px solid var(--line-island);border-radius:999px;color:var(--ink-1);background:var(--surface-island);box-shadow:var(--shadow-island)}
.silk-inline-actions{display:flex;gap:8px;opacity:0;transition:opacity var(--dur-fast) ease}
*:hover>.silk-inline-actions,*:focus-within>.silk-inline-actions{opacity:1}
@media(max-width:859px){.silk-button,.silk-tabs__tab{min-height:44px}.silk-focus-island{padding:16px}.silk-inline-actions{opacity:1}}
```
