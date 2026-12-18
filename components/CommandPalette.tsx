import { SUPPORTED_LANGUAGES } from '../i18n/translations';
import { activeSpace } from '../services/spaceSession';
import { currentAccountId } from '../services/accountScope';
import React, { useEffect, useMemo, useState } from 'react';
import { Command } from 'cmdk';
import { ArrowLeft, Languages, LockKeyhole, Trash2, Zap } from 'lucide-react';
import { AppState, type DiaryEntry, type Language } from '../types';
import type { TranslationDictionary } from '../i18n/translations';
import { getMainModules } from '../features/mobile/mainModules';
import type { MobileMainTab } from '../features/mobile/types';

/**
 * W3.1 — global command palette (⌘K / Ctrl+K).
 *
 * Self-contained: takes a fat callback bag and a snapshot of the
 * current app state (entries, language, etc.). Callers are
 * responsible for opening / closing it via the `open` prop — App.tsx
 * owns the keyboard shortcut so the same shortcut can trigger
 * different things from different surfaces in the future (e.g. a
 * scoped "search this archive" palette).
 *
 * Designed to be the single keyboard-first navigation entry for power
 * users:
 *   - ↑↓ to move between commands
 *   - Enter to run
 *   - ⌘K / Ctrl+K (handled by parent) to toggle visibility
 *   - Esc closes (cmdk built-in)
 *
 * The recent-entries section is capped at 8 to keep the list scroll-
 * free at common viewport heights; users searching for older entries
 * type into the input which fuzzy-matches across the entire entries
 * array.
 */
export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  language: Language;
  appState: AppState;
  t: TranslationDictionary;
  entries: DiaryEntry[];
  onNavigateMainModule: (tab: MobileMainTab) => void;
  onSelectEntry: (entry: DiaryEntry) => void;
  onSetLanguage: (language: Language) => void;
  onLockVault?: () => void;
  onWipeData?: () => void;
}

const LANGUAGE_LABELS: Record<Language, string> = {
  zh: '简体中文',
  en: 'English',
};

const RECENT_ENTRIES_CAP = 8;

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onOpenChange,
  language,
  appState,
  t,
  entries,
  onNavigateMainModule,
  onSelectEntry,
  onSetLanguage,
  onLockVault,
  onWipeData,
}) => {
  const [page, setPage] = useState<'root' | 'language'>('root');
  const [searchValue, setSearchValue] = useState('');

  // Reset palette state every time it opens so the user always sees
  // a clean root view at the top.
  useEffect(() => {
    if (open) {
      setPage('root');
      setSearchValue('');
    }
  }, [open]);

  const recentEntries = useMemo(() => entries.slice(0, RECENT_ENTRIES_CAP), [entries]);
  const mainModules = useMemo(() => getMainModules(language), [language]);

  if (!open) return null;

  const close = () => onOpenChange(false);

  const run = (action: () => void) => {
    close();
    // Defer to the next frame so any focus-restoration cleanup inside
    // cmdk runs before the parent re-renders into a different surface.
    requestAnimationFrame(action);
  };

  const labels = {
    placeholder: t.commandPaletteSearch || 'Search commands or entries…',
    empty: t.commandPaletteEmpty || 'No results.',
    navigation: t.commandPaletteNavigation || 'Navigation',
    danger: t.commandPaletteDanger || 'Danger zone',
    recent: t.commandPaletteRecent || 'Recent entries',
    languagePage: t.commandPaletteLanguage || 'Language',
    back: t.cancel || 'Back',
    switchLanguage: t.switchLanguage || 'Switch language…',
    lockVault: t.lockVault || 'Lock the vault',
    wipeData: currentAccountId()
      ? '清除此设备资料（云端保留）'
      : t.wipeData || 'Wipe all local data',
  };

  return (
    <div
      data-testid="command-palette"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      className="fixed inset-0 z-[10000] flex items-start justify-center pt-[12vh] px-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150"
    >
      <Command
        label={t.commandPaletteTitle || 'Command palette'}
        loop
        className="w-full max-w-xl rounded-2xl border shadow-2xl overflow-hidden bg-white border-cyan-100 text-slate-700"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 px-4 py-3 border-b border-cyan-100/80">
          {page === 'language' && (
            <button
              type="button"
              aria-label={labels.back}
              onClick={() => setPage('root')}
              className="p-1 rounded-md hover:bg-slate-100 text-slate-500"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <Command.Input
            value={searchValue}
            onValueChange={setSearchValue}
            placeholder={page === 'language' ? labels.languagePage : labels.placeholder}
            className="flex-1 bg-transparent outline-none text-sm font-mono placeholder:opacity-50 text-slate-700 placeholder:text-slate-400"
            data-testid="command-palette-input"
          />
          <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-slate-200 text-slate-400 bg-slate-50">
            Esc
          </kbd>
        </div>

        <Command.List className="max-h-80 overflow-y-auto py-2 text-sm text-slate-700">
          <Command.Empty className="py-8 text-center text-xs font-mono text-slate-400">
            {labels.empty}
          </Command.Empty>

          {page === 'root' && (
            <>
              <Command.Group heading={labels.navigation}>
                {mainModules.map(({ id, commandLabel, Icon }) => {
                  const isCurrent =
                    (id === 'past' && appState === AppState.PAST) ||
                    (id === 'now' &&
                      (appState === AppState.NOW || appState === AppState.NOW_TAGS)) ||
                    (id === 'future' && appState === AppState.FUTURE) ||
                    (id === 'avatar' && appState === AppState.NOW_AVATAR_CHAT);
                  if (isCurrent) return null;
                  return (
                    <PaletteItem
                      key={id}
                      icon={<Icon className="w-4 h-4" />}
                      label={commandLabel}
                      onSelect={() => run(() => onNavigateMainModule(id))}
                    />
                  );
                })}
              </Command.Group>

              <Command.Group heading={labels.languagePage}>
                <PaletteItem
                  icon={<Languages className="w-4 h-4" />}
                  label={`${labels.switchLanguage} (${LANGUAGE_LABELS[language]})`}
                  onSelect={() => {
                    setPage('language');
                    setSearchValue('');
                  }}
                />
              </Command.Group>

              {recentEntries.length > 0 && (
                <Command.Group heading={labels.recent}>
                  {recentEntries.map((entry) => (
                    <PaletteItem
                      key={entry.id}
                      icon={<Zap className="w-4 h-4 opacity-60" />}
                      label={entry.title || `Entry ${entry.id}`}
                      onSelect={() => run(() => onSelectEntry(entry))}
                    />
                  ))}
                </Command.Group>
              )}

              {(onLockVault || onWipeData) && (
                <Command.Group heading={labels.danger}>
                  {onLockVault && (
                    <PaletteItem
                      icon={<LockKeyhole className="w-4 h-4 text-amber-500" />}
                      label={labels.lockVault}
                      onSelect={() => {
                        close();
                        onLockVault();
                      }}
                    />
                  )}
                  {onWipeData && (
                    <PaletteItem
                      icon={<Trash2 className="w-4 h-4 text-rose-500" />}
                      label={labels.wipeData}
                      onSelect={() => {
                        const prompt =
                          language === 'zh'
                            ? '确认清除此设备上的所有本地资料？此操作无法撤销。'
                            : 'Clear all local data on this device? This cannot be undone.';
                        if (activeSpace() || window.confirm(prompt)) {
                          close();
                          onWipeData();
                        }
                      }}
                      danger
                    />
                  )}
                </Command.Group>
              )}
            </>
          )}

          {page === 'language' && (
            <Command.Group heading={labels.languagePage}>
              {SUPPORTED_LANGUAGES.map((lang) => (
                <PaletteItem
                  key={lang}
                  icon={
                    <span
                      className={`text-[11px] font-mono uppercase w-4 ${lang === language ? 'text-cyan-500' : 'opacity-50'}`}
                    >
                      {lang}
                    </span>
                  }
                  label={`${LANGUAGE_LABELS[lang]}${lang === language ? ' ✓' : ''}`}
                  onSelect={() => run(() => onSetLanguage(lang))}
                />
              ))}
            </Command.Group>
          )}
        </Command.List>
      </Command>
    </div>
  );
};

interface PaletteItemProps {
  icon: React.ReactNode;
  label: string;
  danger?: boolean;
  onSelect: () => void;
}

const PaletteItem: React.FC<PaletteItemProps> = ({ icon, label, danger, onSelect }) => (
  <Command.Item
    onSelect={onSelect}
    className={`flex items-center gap-3 px-4 py-2.5 cursor-pointer text-sm rounded-md mx-2 transition-colors data-[selected=true]:bg-cyan-50 ${danger ? 'text-rose-600' : ''}`}
  >
    {icon}
    <span className="flex-1 truncate">{label}</span>
  </Command.Item>
);
