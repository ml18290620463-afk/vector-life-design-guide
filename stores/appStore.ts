import { normalizeLanguage } from '../i18n/translations';
import { currentAccountId } from '../services/accountScope';
import { create } from 'zustand';
import { AppState, DiaryEntry, Language } from '../types';
import { AppStorageKeys } from '../services/appSettings';
import { getStoredString, setStoredString } from '../services/browserStorage';
import { canTransitionAppState } from '../services/appStateMachine';
import type { AvatarLaunchContext } from '../features/avatar/types';

interface AppStore {
  appState: AppState;
  language: Language;
  currentUser: string | null;
  userId: string | undefined;
  masterPassword: string | null;
  isUnlocked: boolean;
  selectedEntry: DiaryEntry | null;
  avatarLaunchContext: AvatarLaunchContext | null;
  setAppState: (state: AppState) => void;
  setLanguage: (lang: Language) => void;
  setCurrentUser: (user: string | null) => void;
  setUserId: (userId: string | undefined) => void;
  setMasterPassword: (password: string | null) => void;
  setIsUnlocked: (isUnlocked: boolean) => void;
  setSelectedEntry: (entry: DiaryEntry | null) => void;
  setAvatarLaunchContext: (context: AvatarLaunchContext | null) => void;
}

export const useAppStore = create<AppStore>((set, get) => ({
  appState: AppState.COVER,
  language: normalizeLanguage(getStoredString(AppStorageKeys.language) || 'zh'),
  currentUser: '用户名',
  userId: currentAccountId() ?? 'local-user',
  masterPassword: null,
  isUnlocked: false,
  selectedEntry: null,
  avatarLaunchContext: null,
  setAppState: (state) => {
    const currentState = get().appState;
    if (!canTransitionAppState(currentState, state)) {
      console.warn(`Blocked invalid app state transition: ${currentState} -> ${state}`);
      return;
    }
    set({ appState: state });
  },
  setLanguage: (lang) => {
    const language = normalizeLanguage(lang);
    setStoredString(AppStorageKeys.language, language);
    set({ language });
  },
  setCurrentUser: (currentUser) => set({ currentUser }),
  setUserId: (userId) => set({ userId }),
  setMasterPassword: (masterPassword) => set({ masterPassword }),
  setIsUnlocked: (isUnlocked) => set({ isUnlocked }),
  setSelectedEntry: (selectedEntry) => set({ selectedEntry }),
  setAvatarLaunchContext: (avatarLaunchContext) => set({ avatarLaunchContext }),
}));
