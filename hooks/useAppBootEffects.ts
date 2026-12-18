import { useEffect, useLayoutEffect, useSyncExternalStore } from 'react';
import { TRANSLATIONS } from '../constants';
import type { Language } from '../types';
import { isMobileExperience, subscribeToExperience } from '../lib/previewMode';
import { removeStoredValue } from '../services/browserStorage';
import { SecurityService } from '../services/securityService';

type UseAppBootEffectsOptions = {
  language: Language;
  setCurrentUser: (currentUser: string) => void;
};

export const useAppBootEffects = ({ language, setCurrentUser }: UseAppBootEffectsOptions) => {
  const mobile = useSyncExternalStore(subscribeToExperience, isMobileExperience);

  useEffect(() => {
    setCurrentUser(TRANSLATIONS[language].localUser);
  }, [language, setCurrentUser]);

  useLayoutEffect(() => {
    const classes = document.documentElement.classList;
    classes.toggle('vector-force-mobile', mobile);
    classes.toggle('vector-force-web', !mobile);
    return () => classes.remove('vector-force-mobile', 'vector-force-web');
  }, [mobile]);

  useEffect(() => {
    // The approved palette is fixed. Retire only this profile's obsolete preferences.
    removeStoredValue('vector_theme');
    removeStoredValue('vector_theme_revision');
    const flipped = SecurityService.applyArgon2idDefaults();
    if (flipped) {
      console.info('Argon2id defaults applied (Phase 4.5 §C rollout).');
    }
  }, []);

  return mobile;
};
