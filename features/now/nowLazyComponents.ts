import { lazy } from 'react';

let nowFlowModule: Promise<{ default: typeof import('./NowFlow').NowFlow }> | undefined;

const loadNowFlow = () =>
  (nowFlowModule ??= import('./NowFlow').then((module) => ({ default: module.NowFlow })));

export const preloadNowFlow = () => loadNowFlow();

export const NowFlow = lazy(loadNowFlow);

let avatarWorkspaceModule: Promise<{ default: typeof import('./AvatarWorkspace').AvatarWorkspace }> | undefined;
const loadAvatarWorkspace = () => (avatarWorkspaceModule ??= import('./AvatarWorkspace').then((module) => ({ default: module.AvatarWorkspace })));
export const preloadAvatarWorkspace = () => loadAvatarWorkspace();
export const AvatarWorkspace = lazy(loadAvatarWorkspace);
