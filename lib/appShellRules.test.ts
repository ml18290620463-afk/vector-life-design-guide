import { describe, expect, it } from 'vitest';
import { AppState } from '../types';
import {
  isNowSurfaceState,
  isPastSurfaceState,
  isWorkspaceState,
  shouldShowLoadingOverlay,
  shouldUseMobileShell,
} from './appShellRules';

describe('appShellRules', () => {
  it('uses the mobile shell only for mobile main tabs', () => {
    expect(shouldUseMobileShell(true, 'past')).toBe(true);
    expect(shouldUseMobileShell(true, null)).toBe(false);
    expect(shouldUseMobileShell(false, 'past')).toBe(false);
  });

  it('keeps the workspace separate from the entry gates', () => {
    expect(isWorkspaceState(AppState.NOW)).toBe(true);
    expect(isWorkspaceState(AppState.NOW_TAGS)).toBe(true);
    expect(isWorkspaceState(AppState.NOW_AVATAR_CHAT)).toBe(true);
    expect(isWorkspaceState(AppState.FUTURE)).toBe(true);
    expect(isWorkspaceState(AppState.VIEWER)).toBe(true);
    expect(isWorkspaceState(AppState.COVER)).toBe(false);
    expect(isWorkspaceState(AppState.PAST)).toBe(true);
    expect(isWorkspaceState(AppState.LOGIN)).toBe(false);
    expect(isWorkspaceState(AppState.ONBOARDING)).toBe(false);
  });

  it('keeps every surface usable while background data loading completes', () => {
    expect(shouldShowLoadingOverlay(true, AppState.PAST)).toBe(false);
    expect(shouldShowLoadingOverlay(true, AppState.NOW)).toBe(false);
    expect(shouldShowLoadingOverlay(true, AppState.FUTURE)).toBe(false);
    expect(shouldShowLoadingOverlay(true, AppState.COVER)).toBe(false);
    expect(shouldShowLoadingOverlay(false, AppState.PAST)).toBe(false);
  });

  it('groups past and now shell states', () => {
    expect(isPastSurfaceState(AppState.PAST)).toBe(true);
    expect(isPastSurfaceState(AppState.NOW)).toBe(false);
    expect(isNowSurfaceState(AppState.NOW)).toBe(true);
    expect(isNowSurfaceState(AppState.NOW_TAGS)).toBe(true);
    expect(isNowSurfaceState(AppState.NOW_AVATAR_CHAT)).toBe(true);
    expect(isNowSurfaceState(AppState.PAST)).toBe(false);
  });
});
