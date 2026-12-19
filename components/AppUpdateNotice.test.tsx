import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { serviceWorkerStatus } from '../lib/pwaRegister';
import { AppUpdateNotice } from './AppUpdateNotice';
import { useAppStore } from '../stores/appStore';
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
it('does not interrupt the page when no update is available', () => {
  render(<AppUpdateNotice />);
  expect(screen.queryByLabelText('版本更新')).toBeNull();
});
it('requires explicit inline confirmation before reloading a writing session', async () => {
  vi.spyOn(serviceWorkerStatus, 'isUpdateAvailable').mockReturnValue(true);
  const apply = vi.spyOn(serviceWorkerStatus, 'applyUpdate').mockResolvedValue();
  render(<AppUpdateNotice />);
  fireEvent.click(screen.getByText('保存好了，更新'));
  expect(apply).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('取消'));
  expect(apply).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('保存好了，更新'));
  fireEvent.click(screen.getByText('确认重新载入'));
  await waitFor(() => expect(apply).toHaveBeenCalledOnce());
});
it('preserves a retry path if updating fails', async () => {
  vi.spyOn(serviceWorkerStatus, 'isUpdateAvailable').mockReturnValue(true);
  vi.spyOn(serviceWorkerStatus, 'applyUpdate').mockRejectedValue(new Error('offline'));
  render(<AppUpdateNotice />);
  fireEvent.click(screen.getByText('保存好了，更新'));
  fireEvent.click(screen.getByText('确认重新载入'));
  expect((await screen.findByRole('alert')).textContent).toContain('更新失败');
  expect((screen.getByText('确认重新载入') as HTMLButtonElement).disabled).toBe(false);
});
it('keeps update confirmation in the selected language and allows postponing', () => {
  const language = useAppStore.getState().language;
  useAppStore.setState({ language: 'en' });
  try {
    vi.spyOn(serviceWorkerStatus, 'isUpdateAvailable').mockReturnValue(true);
    const apply = vi.spyOn(serviceWorkerStatus, 'applyUpdate').mockResolvedValue();
    render(<AppUpdateNotice />);
    fireEvent.click(screen.getByText('Saved, update'));
    expect(screen.getByText('Reload this tab')).toBeTruthy();
    fireEvent.click(screen.getByText('Cancel'));
    fireEvent.click(screen.getByText('Later'));
    expect(screen.queryByLabelText('App update')).toBeNull();
    expect(apply).not.toHaveBeenCalled();
  } finally {
    cleanup();
    useAppStore.setState({ language });
  }
});
