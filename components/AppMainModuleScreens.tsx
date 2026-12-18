import type { FC } from 'react';
import { useCallback, useRef, useState } from 'react';
import type {
  ActionItem,
  DiaryEntry,
  Language,
  PatternPrincipleLink,
  PatternPrincipleLinkStatus,
  PatternPrincipleRelation,
  Principle,
  PrincipleApplication,
} from '../types';
import { AppState } from '../types';
import type { PastReadingPosition } from '../features/past/PastRepository';
import type { PastFilters } from '../features/mobile/pastSearch';
import type { MobileMainTab } from '../features/mobile/types';
import type { AppNowRoutePath } from '../lib/appPathRules';
import { isNowSurfaceState, isPastSurfaceState } from '../lib/appShellRules';
import {
  FuturePage,
  PastRepository,
  preloadPastRepository,
} from '../features/mobile/mobileLazyComponents';
import { NowModuleContent } from './DesktopNowFrame';
import { AppPageFrame } from './AppPageFrame';
import type { AvatarLaunchContext } from '../features/avatar/types';
import type { ActionDraftContext, PracticeReflectionContext } from '../types/future';
import type { PrincipleRevisionKind } from '../services/principleRevision';

type AppMainModuleScreensProps = {
  sourceEntryId?: string;
  onCloseSource: () => void;
  onSetPassword?: (password: string) => Promise<void>;
  onUnlockAvatar?: () => void;
  actions: ActionItem[];
  onAddAction: (action: Omit<ActionItem, 'id' | 'createdAt' | 'updatedAt'>) => Promise<ActionItem>;
  onUpdateAction: (action: ActionItem) => Promise<void> | void;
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
  nowRoute: AppNowRoutePath;
  onExitNow: () => void;
  onMainModuleNavigate: (tab: MobileMainTab) => void;
  onMainModuleIntent?: (tab: MobileMainTab) => void;
  onMobileTabChange: (tab: MobileMainTab) => void;
  onNowRecordComplete: () => void;
  onNowRouteChange: (route: AppNowRoutePath) => void;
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
  updatePrinciple: (principle: Principle) => void;
  revisePrinciple: (
    original: Principle,
    text: string,
    revisionKind: PrincipleRevisionKind,
    consent?: Pick<Principle, 'aiVisibility' | 'aiConsentAt' | 'application'>,
  ) => void | Promise<void>;
  mobileMainTab: MobileMainTab | null;
  useMobileShell: boolean;
  avatarLaunchContext: AvatarLaunchContext;
};

export const AppMainModuleScreens: FC<AppMainModuleScreensProps> = ({
  sourceEntryId,
  onCloseSource,
  onSetPassword,
  onUnlockAvatar,
  actions,
  addPrinciple,
  appState,
  deletePrinciple,
  deleteEntries,
  entries,
  language,
  nowRoute,
  onExitNow,
  onMainModuleNavigate,
  onMainModuleIntent,
  onMobileTabChange,
  onNowRecordComplete,
  onNowRouteChange,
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
  updatePrinciple,
  revisePrinciple,
  mobileMainTab,
  useMobileShell,
  avatarLaunchContext,
}) => {
  const [futureGoalId, setFutureGoalId] = useState<string>();
  const [futureActionContext, setFutureActionContext] = useState<ActionDraftContext | null>(null);
  const pastPosition = useRef<PastReadingPosition>({});
  const [pastSection, setPastSection] = useState<'timeline' | 'principle'>('timeline');
  const [pastQuery, setPastQuery] = useState('');
  const [pastFilters, setPastFilters] = useState<PastFilters>();
  const rememberPastView = useCallback(
    (view: { section: 'timeline' | 'principle'; query: string; filters: PastFilters }) => {
      setPastSection(view.section);
      setPastQuery(view.query);
      setPastFilters(view.filters);
    },
    [],
  );
  const [practiceReflectionContext, setPracticeReflectionContext] =
    useState<PracticeReflectionContext | null>(null);
  const navigate = useMobileShell ? onMobileTabChange : onMainModuleNavigate;
  const openFutureGoal = (goalId: string) => {
    setFutureGoalId(goalId);
    navigate('future');
  };
  const openFutureAction = (context: ActionDraftContext) => {
    setFutureActionContext(context);
    navigate('future');
  };
  const reviewSavedRecord = async () => {
    // Keep the composer usable if the first installation was interrupted.
    await preloadPastRepository();
    pastPosition.current = { principle: pastPosition.current.principle };
    setPastSection('timeline');
    setPastQuery('');
    setPastFilters(undefined);
    navigate('past');
  };
  const openPastReflection = useCallback(
    (context: PracticeReflectionContext) => {
      setPracticeReflectionContext(context);
      pastPosition.current.principle = 0;
      setPastSection('principle');
      navigate('past');
    },
    [navigate],
  );
  if (!mobileMainTab) return null;
  return (
    <AppPageFrame
      mobileShell={useMobileShell}
      activeTab={mobileMainTab}
      variant={mobileMainTab === 'avatar' || mobileMainTab === 'now' ? mobileMainTab : 'default'}
      language={language}
      onNavigate={navigate}
      onNavigateIntent={onMainModuleIntent}
    >
      {isPastSurfaceState(appState) && (
        <PastRepository
          source={sourceEntryId ? { id: sourceEntryId, close: onCloseSource } : undefined}
          mobileShell={useMobileShell}
          onOpenFutureAction={openFutureAction}
          draftPassword={draftPassword}
          onAppendSupplement={onAppendSupplement}
          onChangeAIVisibility={onChangeAIVisibility}
          onRelatedEntriesResolved={onRelatedEntriesResolved}
          initialSection={pastSection}
          initialQuery={pastQuery}
          initialFilters={pastFilters}
          readingPosition={pastPosition}
          onOpenNow={() => navigate('now')}
          onViewChange={rememberPastView}
          practiceReflectionContext={practiceReflectionContext}
          onPracticeReflectionContextDismiss={() => setPracticeReflectionContext(null)}
          onOpenFutureGoal={openFutureGoal}
          language={language}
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

      {isNowSurfaceState(appState) && (
        <NowModuleContent
          mobileShell={useMobileShell}
          onSetPassword={onSetPassword}
          onUnlockAvatar={onUnlockAvatar}
          nowRoute={nowRoute}
          language={language}
          pastEntries={entries}
          principles={principles}
          actions={actions}
          onRouteChange={onNowRouteChange}
          onExit={onExitNow}
          onPersistRecord={onPersistNowRecord}
          onRecordComplete={onNowRecordComplete}
          onReviewSavedRecord={reviewSavedRecord}
          avatarLaunchContext={avatarLaunchContext}
          onSelectEntry={(entryId) => {
            const entry = entries.find((item) => item.id === entryId);
            if (entry) onSelectEntry(entry);
          }}
          onNavigate={navigate}
        />
      )}
      {appState === AppState.FUTURE && (
        <FuturePage
          language={language}
          initialGoalId={futureGoalId}
          initialActionContext={futureActionContext}
          onContextConsumed={() => setFutureActionContext(null)}
          entries={entries}
          principles={principles}
          onSelectEntry={onSelectEntry}
          onNavigateModule={navigate}
          onReflectInPast={openPastReflection}
        />
      )}
    </AppPageFrame>
  );
};
