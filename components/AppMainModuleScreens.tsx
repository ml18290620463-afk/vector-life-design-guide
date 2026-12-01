import { MobileShell } from '../features/mobile/MobileShell';
import type { FC } from 'react';
import { Suspense, useCallback, useState } from 'react';
import type {
  ActionItem,
  DiaryEntry,
  Language,
  PatternPrincipleLink,
  PatternPrincipleLinkStatus,
  PatternPrincipleRelation,
  Principle,
  PrincipleApplication,
  Theme,
} from '../types';
import { AppState } from '../types';
import type { MobileMainTab } from '../features/mobile/types';
import type { NowRoute } from '../features/now/types/now';
import { isNowSurfaceState, isPastSurfaceState } from '../lib/appShellRules';
import { FuturePage, PastRepository } from '../features/mobile/mobileLazyComponents';
import { NowFlow } from '../features/now/nowLazyComponents';
import { AvatarWorkspace } from '../features/avatar/avatarWorkspaceLazy';
import { DesktopNowFrame } from './DesktopNowFrame';
import { ScreenLoader } from './ScreenLoader';
import { AppPageFrame } from './AppPageFrame';
import type { AvatarLaunchContext } from '../features/avatar/types';
import type { ActionDraftContext, PracticeReflectionContext } from '../types/future';
import type { PrincipleRevisionKind } from '../services/principleRevision';

type AppMainModuleScreensProps = {
  onSetPassword?: (password: string) => Promise<void>;
  onUnlockAvatar?: () => void;
  actions: ActionItem[];
  onAddAction: (action: Omit<ActionItem, 'id' | 'createdAt' | 'updatedAt'>) => Promise<ActionItem>;
  onUpdateAction: (action: ActionItem) => Promise<void> | void;
  onActionResultRecorded: (actionId: string, resultEntryId: string) => Promise<void> | void;
  patternPrincipleLinks: PatternPrincipleLink[];
  onAddPatternPrincipleLink: (
    patternId: string,
    principleId: string,
    relation?: PatternPrincipleRelation,
    status?: PatternPrincipleLinkStatus,
  ) => void;
  onUpdatePatternPrincipleLink: (link: PatternPrincipleLink) => void;
  onRemovePatternPrincipleLink: (id: string) => void;
  addPrinciple: (
    text: string,
    year: number,
    showOnHome: boolean,
    derivedFromEntryIds?: string[],
    application?: PrincipleApplication,
    sourcePatternIds?: string[],
    tags?: string[],
    derivedFromPracticeIds?: string[],
    aiVisibility?: 'private' | 'allowed',
  ) => void;
  appState: AppState;
  deletePrinciple: (id: string) => void;
  deleteEntries: (ids: string[], retainDerivedKnowledge?: boolean) => Promise<void> | void;
  entries: DiaryEntry[];
  language: Language;
  mobileMainTab: MobileMainTab | null;
  nowRoute: NowRoute;
  onExitNow: () => void;
  onMainModuleNavigate: (tab: MobileMainTab) => void;
  onMainModuleIntent?: (tab: MobileMainTab) => void;
  onMobileTabChange: (tab: MobileMainTab) => void;
  onNowRecordComplete: () => void;
  onNowRouteChange: (route: NowRoute) => void;
  onPersistNowRecord: (
    payload: Omit<DiaryEntry, 'id' | 'createdAt' | 'isLocked'>,
  ) => Promise<DiaryEntry>;
  onAppendSupplement?: (
    entryId: string,
    content: string,
    supplementId: string,
    aiVisibility: 'private' | 'allowed',
  ) => Promise<void>;
  onChangeAIVisibility?: (entryId: string, aiVisibility: 'private' | 'allowed') => Promise<void>;
  draftPassword?: string | null;
  onRelatedEntriesResolved: (entryId: string, relatedEntryIds: string[]) => void | Promise<void>;
  onSelectEntry: (entry: DiaryEntry) => void;
  principles: Principle[];
  guidingStars: string[];
  theme: Theme;
  updatePrinciple: (principle: Principle) => void;
  revisePrinciple: (
    original: Principle,
    text: string,
    revisionKind: PrincipleRevisionKind,
    consent?: Pick<Principle, 'aiVisibility' | 'aiConsentAt' | 'application'>,
  ) => void | Promise<void>;
  useMobileShell: boolean;
  avatarLaunchContext: AvatarLaunchContext;
};

export const AppMainModuleScreens: FC<AppMainModuleScreensProps> = ({
  onSetPassword,
  onUnlockAvatar,
  actions,
  addPrinciple,
  appState,
  deletePrinciple,
  deleteEntries,
  entries,
  language,
  mobileMainTab,
  nowRoute,
  onExitNow,
  onMainModuleNavigate,
  onMainModuleIntent,
  onMobileTabChange,
  onNowRecordComplete,
  onNowRouteChange,
  onActionResultRecorded,
  patternPrincipleLinks,
  onAddPatternPrincipleLink,
  onUpdatePatternPrincipleLink,
  onRemovePatternPrincipleLink,
  onPersistNowRecord,
  onRelatedEntriesResolved,
  onAppendSupplement,
  onChangeAIVisibility,
  draftPassword,
  onSelectEntry,
  principles,
  theme,
  updatePrinciple,
  revisePrinciple,
  useMobileShell,
  avatarLaunchContext,
}) => {
  const [futureGoalId, setFutureGoalId] = useState<string>();
  const [futureActionContext, setFutureActionContext] = useState<ActionDraftContext | null>(null);
  const [pastSection, setPastSection] = useState<'timeline' | 'principle'>('timeline');
  const [pastQuery, setPastQuery] = useState('');
  const rememberPastView = useCallback(
    (view: { section: 'timeline' | 'principle'; query: string }) => {
      setPastSection(view.section);
      setPastQuery(view.query);
    },
    [],
  );
  const [practiceReflectionContext, setPracticeReflectionContext] =
    useState<PracticeReflectionContext | null>(null);
  const openFutureGoal = (goalId: string) => {
    setFutureGoalId(goalId);
    (useMobileShell ? onMobileTabChange : onMainModuleNavigate)('future');
  };
  const openFutureAction = (context: ActionDraftContext) => {
    setFutureActionContext(context);
    (useMobileShell ? onMobileTabChange : onMainModuleNavigate)('future');
  };
  const reviewSavedRecord = () => {
    setPastSection('timeline');
    setPastQuery('');
    (useMobileShell ? onMobileTabChange : onMainModuleNavigate)('past');
  };
  const openPastReflection = useCallback(
    (context: PracticeReflectionContext) => {
      setPracticeReflectionContext(context);
      setPastSection('principle');
      (useMobileShell ? onMobileTabChange : onMainModuleNavigate)('past');
    },
    [onMainModuleNavigate, onMobileTabChange, useMobileShell],
  );
  const openAvatar = () => {
    (useMobileShell ? onMobileTabChange : onMainModuleNavigate)('avatar');
  };
  const Workspace =
    nowRoute === 'avatar-chat' || nowRoute === 'avatar-settings' ? AvatarWorkspace : NowFlow;
  return (
    <>
      {useMobileShell && mobileMainTab && (
        <MobileShell
          activeTab={mobileMainTab}
          language={language}
          onTabChange={onMobileTabChange}
          onTabIntent={onMainModuleIntent}
        >
          <Suspense
            fallback={
              <div role="status" className="module-loading">
                {language === 'zh' ? '正在打开…' : 'Opening…'}
              </div>
            }
          >
            {isPastSurfaceState(appState) && (
              <PastRepository
                onOpenFutureAction={openFutureAction}
                draftPassword={draftPassword}
                onAppendSupplement={onAppendSupplement}
                onChangeAIVisibility={onChangeAIVisibility}
                onRelatedEntriesResolved={onRelatedEntriesResolved}
                initialSection={pastSection}
                initialQuery={pastQuery}
                onViewChange={rememberPastView}
                practiceReflectionContext={practiceReflectionContext}
                onPracticeReflectionContextDismiss={() => setPracticeReflectionContext(null)}
                onOpenFutureGoal={openFutureGoal}
                language={language}
                theme={theme}
                entries={entries}
                principles={principles}
                onAddPrinciple={addPrinciple}
                onDeletePrinciple={deletePrinciple}
                onUpdatePrinciple={updatePrinciple}
                onRevisePrinciple={revisePrinciple}
                onSelectEntry={onSelectEntry}
                onDeleteEntries={deleteEntries}
              />
            )}
            {appState === AppState.FUTURE && (
              <FuturePage
                language={language}
                initialGoalId={futureGoalId}
                initialActionContext={futureActionContext}
                entries={entries}
                principles={principles}
                onSelectEntry={onSelectEntry}
                onNavigateModule={onMobileTabChange}
                onReflectInPast={openPastReflection}
              />
            )}
            {isNowSurfaceState(appState) && (
              <Workspace
                onSetPassword={onSetPassword}
                onUnlockAvatar={onUnlockAvatar}
                onNavigateModule={onMobileTabChange}
                route={nowRoute}
                theme={theme}
                language={language}
                mobileShell
                pastEntries={entries}
                principles={principles}
                actions={actions}
                onRouteChange={onNowRouteChange}
                onExit={onExitNow}
                onPersistRecord={onPersistNowRecord}
                onRelatedEntriesResolved={onRelatedEntriesResolved}
                onRecordComplete={onNowRecordComplete}
                onReviewSavedRecord={reviewSavedRecord}
                onOpenFutureAction={openFutureAction}
                onActionResultRecorded={onActionResultRecorded}
                onUpdatePrinciple={updatePrinciple}
                avatarLaunchContext={avatarLaunchContext}
                onSelectEntry={(entryId) => {
                  const entry = entries.find((item) => item.id === entryId);
                  if (entry) onSelectEntry(entry);
                }}
              />
            )}
          </Suspense>
        </MobileShell>
      )}

      {!useMobileShell && isPastSurfaceState(appState) && (
        <Suspense fallback={<ScreenLoader language={language} />}>
          <AppPageFrame
            activeTab="past"
            language={language}
            onNavigate={onMainModuleNavigate}
            onNavigateIntent={onMainModuleIntent}
          >
            <PastRepository
              onOpenFutureAction={openFutureAction}
              draftPassword={draftPassword}
              onAppendSupplement={onAppendSupplement}
              onChangeAIVisibility={onChangeAIVisibility}
              onRelatedEntriesResolved={onRelatedEntriesResolved}
              initialSection={pastSection}
              initialQuery={pastQuery}
              onViewChange={rememberPastView}
              practiceReflectionContext={practiceReflectionContext}
              onPracticeReflectionContextDismiss={() => setPracticeReflectionContext(null)}
              onOpenFutureGoal={openFutureGoal}
              language={language}
              theme={theme}
              entries={entries}
              principles={principles}
              onAddPrinciple={addPrinciple}
              onDeletePrinciple={deletePrinciple}
              onUpdatePrinciple={updatePrinciple}
              onRevisePrinciple={revisePrinciple}
              onSelectEntry={onSelectEntry}
              onDeleteEntries={deleteEntries}
            />
          </AppPageFrame>
        </Suspense>
      )}

      {!useMobileShell && isNowSurfaceState(appState) && (
        <Suspense fallback={<ScreenLoader language={language} />}>
          <DesktopNowFrame
            onSetPassword={onSetPassword}
            onUnlockAvatar={onUnlockAvatar}
            nowRoute={nowRoute}
            theme={theme}
            language={language}
            pastEntries={entries}
            principles={principles}
            actions={actions}
            onRouteChange={onNowRouteChange}
            onExit={onExitNow}
            onPersistRecord={onPersistNowRecord}
            onRelatedEntriesResolved={onRelatedEntriesResolved}
            onRecordComplete={onNowRecordComplete}
            onReviewSavedRecord={reviewSavedRecord}
            onOpenFutureAction={openFutureAction}
            onActionResultRecorded={onActionResultRecorded}
            onUpdatePrinciple={updatePrinciple}
            avatarLaunchContext={avatarLaunchContext}
            onSelectEntry={(entryId) => {
              const entry = entries.find((item) => item.id === entryId);
              if (entry) onSelectEntry(entry);
            }}
            onNavigate={onMainModuleNavigate}
            onNavigateIntent={onMainModuleIntent}
          />
        </Suspense>
      )}

      {!useMobileShell && appState === AppState.FUTURE && (
        <Suspense fallback={<ScreenLoader language={language} />}>
          <AppPageFrame
            activeTab="future"
            language={language}
            onNavigate={onMainModuleNavigate}
            onNavigateIntent={onMainModuleIntent}
          >
            <FuturePage
              language={language}
              initialGoalId={futureGoalId}
              initialActionContext={futureActionContext}
              entries={entries}
              principles={principles}
              onSelectEntry={onSelectEntry}
              onNavigateModule={onMainModuleNavigate}
              onReflectInPast={openPastReflection}
            />
          </AppPageFrame>
        </Suspense>
      )}
    </>
  );
};
