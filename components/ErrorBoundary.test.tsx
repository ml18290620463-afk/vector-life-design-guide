import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { useAppStore } from '../stores/appStore';
import { createSpaceSlots, generateRecoveryKey, unlockSpaceKeys } from '../services/spaceKeys';
import { activeSpace, beginSpace, endSpace } from '../services/spaceSession';
import { ErrorBoundary } from './ErrorBoundary';

const sample = 'private-note-sentinel';
function BrokenEntry(): never {
  throw new Error(sample);
}

afterEach(() => {
  cleanup();
  endSpace();
  useAppStore.setState(useAppStore.getInitialState());
  vi.restoreAllMocks();
});

it.each([
  ['zh', '重新打开'],
  ['en', 'Reload'],
] as const)('clears the session and hides the failed entry in %s', async (language, label) => {
  const pass = crypto.randomUUID();
  const session = await unlockSpaceKeys(await createSpaceSlots(pass, generateRecoveryKey()), pass);
  beginSpace(session);
  useAppStore.setState({ language, isUnlocked: true, masterPassword: session.secret });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  render(
    <ErrorBoundary>
      <BrokenEntry />
    </ErrorBoundary>,
  );
  expect(screen.getByRole('button', { name: label })).toBeTruthy();
  expect(screen.getByRole('alert').textContent).not.toContain(sample);
  expect(activeSpace()).toBeUndefined();
  expect(session.secret).toBe('');
  expect(useAppStore.getState()).toMatchObject({ isUnlocked: false, masterPassword: null });
});
