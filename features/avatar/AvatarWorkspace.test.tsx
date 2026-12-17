import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clear } from 'idb-keyval';
import { useAppStore } from '../../stores/appStore';
import { initializeAvatarOntology } from '../../services/avatarOntologyStore';
import { AvatarWorkspace } from './AvatarWorkspace';

vi.mock('./components/AvatarDataModelCenter', () => ({
  AvatarDataModelCenter: ({ onBack }: { onBack: () => void }) => (
    <section aria-label="设置与备份">
      <button type="button" onClick={onBack}>
        返回对话
      </button>
    </section>
  ),
}));

describe('AvatarWorkspace settings keep-alive', () => {
  beforeEach(async () => {
    await clear();
    localStorage.clear();
    useAppStore.setState({ masterPassword: null, isUnlocked: true, userId: 'u1' });
    await initializeAvatarOntology();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ configured: true, provider: 'openrouter' }),
      }),
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('preserves unsent chat draft when navigating to settings and returning, and clears on lock', async () => {
    const onRouteChange = vi.fn();
    const { rerender } = render(
      <AvatarWorkspace
        route="avatar-chat"
        theme="light"
        language="zh"
        onRouteChange={onRouteChange}
        pastEntries={[]}
      />,
    );
    const input = (await screen.findByRole('textbox', { name: '对话内容' })) as HTMLInputElement;
    fireEvent.change(input, { target: { value: '还没发出的半句话' } });
    expect(input.value).toBe('还没发出的半句话');

    rerender(
      <AvatarWorkspace
        route="avatar-settings"
        theme="light"
        language="zh"
        onRouteChange={onRouteChange}
        pastEntries={[]}
      />,
    );
    expect(await screen.findByRole('region', { name: '设置与备份' })).toBeTruthy();

    rerender(
      <AvatarWorkspace
        route="avatar-chat"
        theme="light"
        language="zh"
        onRouteChange={onRouteChange}
        pastEntries={[]}
      />,
    );
    const restoredInput = (await screen.findByRole('textbox', {
      name: '对话内容',
    })) as HTMLInputElement;
    expect(restoredInput.value).toBe('还没发出的半句话');

    // Locking the vault while on settings destroys the hidden chat instance.
    rerender(
      <AvatarWorkspace
        route="avatar-settings"
        theme="light"
        language="zh"
        onRouteChange={onRouteChange}
        pastEntries={[]}
      />,
    );
    useAppStore.setState({ isUnlocked: false });
    rerender(
      <AvatarWorkspace
        route="avatar-settings"
        theme="light"
        language="zh"
        onRouteChange={onRouteChange}
        pastEntries={[]}
      />,
    );
    expect(screen.queryByRole('textbox', { name: '对话内容' })).toBeNull();
  });
});
