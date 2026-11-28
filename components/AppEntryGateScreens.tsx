import type { NowDraft } from '../features/now/types/now';
import type { FC } from 'react';
import { Suspense } from 'react';
import type { Language, Principle, Theme } from '../types';
import { AppState } from '../types';
import { CoverScreen, MasterLock, Onboarding } from './appLazyComponents';
import { ScreenLoader } from './ScreenLoader';

type AppEntryGateScreensProps = {
  appState: AppState;
  homePrinciples: Principle[];
  language: Language;
  loading: boolean;
  onCancelToCover: () => void;
  onMigrate?: () => void;
  onOnboardingComplete: (
    password: string,
    directory: string[],
    selection: string[],
    draft?: NowDraft,
  ) => void | Promise<void>;
  onRecoveryPasswordReset: (password: string) => void | Promise<void>;
  onReturningUserUnlock: (password: string) => void;
  onSetLanguage: (language: Language) => void;
  onStartFromCover: () => void;
  onTryDemo?: () => void;
  passwordHash: string | null;
  passwordSalt: string | null;
  theme: Theme;
};

export const AppEntryGateScreens: FC<AppEntryGateScreensProps> = ({
  appState,
  homePrinciples,
  language,
  loading,
  onCancelToCover,
  onMigrate,
  onOnboardingComplete,
  onRecoveryPasswordReset,
  onReturningUserUnlock,
  onSetLanguage,
  onStartFromCover,
  onTryDemo,
  passwordHash,
  passwordSalt,
  theme,
}) => (
  <>
    {!loading && appState === AppState.COVER && (
      <Suspense fallback={<ScreenLoader language={language} />}>
        <CoverScreen
          onSetLanguage={onSetLanguage}
          onStart={onStartFromCover}
          language={language}
          principles={homePrinciples}
          theme={theme}
          onMigrate={onMigrate}
          onTryDemo={onTryDemo}
        />
      </Suspense>
    )}

    {appState === AppState.ONBOARDING && (
      <Suspense fallback={<ScreenLoader language={language} />}>
        <Onboarding
          language={language}
          onSetLanguage={onSetLanguage}
          theme={theme}
          onComplete={onOnboardingComplete}
          onCancel={onCancelToCover}
        />
      </Suspense>
    )}

    {appState === AppState.LOGIN && passwordHash && (
      <Suspense fallback={<ScreenLoader language={language} />}>
        <MasterLock
          language={language}
          onSetLanguage={onSetLanguage}
          theme={theme}
          passwordHash={passwordHash}
          passwordSalt={passwordSalt}
          onUnlock={onReturningUserUnlock}
          onResetPassword={onRecoveryPasswordReset}
          onCancel={onCancelToCover}
          onTryDemo={onTryDemo}
        />
      </Suspense>
    )}
  </>
);
