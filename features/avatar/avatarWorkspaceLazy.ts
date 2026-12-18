import { lazy } from 'react';

let avatarWorkspaceModule:
  | Promise<{ default: typeof import('./AvatarWorkspace').AvatarWorkspace }>
  | undefined;
const loadAvatarWorkspace = () =>
  (avatarWorkspaceModule ??= import('./AvatarWorkspace').then((module) => ({
    default: module.AvatarWorkspace,
  })));
export const preloadAvatarWorkspace = () => loadAvatarWorkspace();
export const AvatarWorkspace = lazy(loadAvatarWorkspace);
