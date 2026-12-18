import type { NowDraft } from '../features/now/types/now';
import type { FC } from 'react';
import { Suspense } from 'react';
import type { Language } from '../types';
import { AppState } from '../types';
import { CoverScreen, MasterLock, Onboarding, MotionPreferences } from './appLazyComponents';
import { ScreenLoader } from './ScreenLoader';

type AppEntryGateScreensProps = {
  appState: AppState;
  language: Language;
  loading: boolean;
  onCancelToCover: () => void;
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
};

export const AppEntryGateScreens: FC<AppEntryGateScreensProps> = ({
  appState,
  language,
  loading,
  onCancelToCover,
  onOnboardingComplete,
  onRecoveryPasswordReset,
  onReturningUserUnlock,
  onSetLanguage,
  onStartFromCover,
  onTryDemo,
  passwordHash,
  passwordSalt,
}) => (
  <>
    {!loading && appState === AppState.COVER && (
      <Suspense fallback={<ScreenLoader language={language} />}>
        <CoverScreen
          onSetLanguage={onSetLanguage}
          onStart={onStartFromCover}
          language={language}
          onTryDemo={onTryDemo}
        />
      </Suspense>
    )}

    {appState === AppState.ONBOARDING && (
      <Suspense fallback={<ScreenLoader language={language} />}>
        <Onboarding
          language={language}
          onSetLanguage={onSetLanguage}
          onComplete={onOnboardingComplete}
          onCancel={onCancelToCover}
        />
      </Suspense>
    )}

    {appState === AppState.LOGIN && passwordHash && (
      <Suspense fallback={<ScreenLoader language={language} />}>
        <MotionPreferences>
          <MasterLock
            language={language}
            onSetLanguage={onSetLanguage}
            passwordHash={passwordHash}
            passwordSalt={passwordSalt}
            onUnlock={onReturningUserUnlock}
            onResetPassword={onRecoveryPasswordReset}
            onCancel={onCancelToCover}
            onTryDemo={onTryDemo}
          />
        </MotionPreferences>
      </Suspense>
    )}
  </>
);
