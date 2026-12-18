import { lazy } from 'react';

export const CoverScreen = lazy(() =>
  import('./CoverScreen').then((module) => ({ default: module.CoverScreen })),
);

export const SpaceTimeBackground = lazy(() =>
  import('./SpaceTimeBackground').then((module) => ({
    default: module.SpaceTimeBackground,
  })),
);

export const Onboarding = lazy(() =>
  import('./Onboarding').then((module) => ({ default: module.Onboarding })),
);

// Motion is only needed on secondary account or billing screens. The local
// cover, workspace and error fallback work without the animation runtime.
export const MotionPreferences = lazy(() =>
  import('./AppMotionConfig').then((module) => ({ default: module.AppMotionConfig })),
);

export const MasterLock = lazy(() =>
  import('./MasterLock').then((module) => ({ default: module.MasterLock })),
);

export const CommandPalette = lazy(() =>
  import('./CommandPalette').then((module) => ({ default: module.CommandPalette })),
);
