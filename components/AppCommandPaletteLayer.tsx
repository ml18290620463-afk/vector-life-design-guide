import type { FC } from 'react';
import { Suspense } from 'react';
import type { AppState, DiaryEntry, Language } from '../types';
import { TRANSLATIONS } from '../constants';
import { CommandPalette } from './appLazyComponents';
import type { MobileMainTab } from '../features/mobile/types';

type AppCommandPaletteLayerProps = {
  appState: AppState;
  entries: DiaryEntry[];
  language: Language;
  onLockVault?: () => void;
  onNavigateMainModule: (tab: MobileMainTab) => void;
  onOpenChange: (open: boolean) => void;
  onSelectEntry: (entry: DiaryEntry) => void;
  onSetLanguage: (language: Language) => void;
  onWipeData?: () => void;
  open: boolean;
};

export const AppCommandPaletteLayer: FC<AppCommandPaletteLayerProps> = ({
  appState,
  entries,
  language,
  onLockVault,
  onNavigateMainModule,
  onOpenChange,
  onSelectEntry,
  onSetLanguage,
  onWipeData,
  open,
}) =>
  open ? (
    <Suspense fallback={null}>
      <CommandPalette
        open={open}
        onOpenChange={onOpenChange}
        language={language}
        appState={appState}
        t={TRANSLATIONS[language]}
        entries={entries}
        onNavigateMainModule={onNavigateMainModule}
        onSelectEntry={onSelectEntry}
        onSetLanguage={onSetLanguage}
        onLockVault={onLockVault}
        onWipeData={onWipeData}
      />
    </Suspense>
  ) : null;
