import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AvatarReliabilityAssistant } from './AvatarReliabilityAssistant';

const mocks = vi.hoisted(() => ({
  inspect: vi.fn(),
  exportFile: vi.fn(),
  partial: vi.fn(),
  download: vi.fn(),
  decrypt: vi.fn(),
  restore: vi.fn(),
  drill: vi.fn(),
}));
vi.mock('../../../stores/appStore', () => ({
  useAppStore: Object.assign(
    (selector?: (state: object) => unknown) => {
      const state = {
        language: 'zh',
        isUnlocked: true,
        masterPassword: 'target-key',
        userId: 'account',
      };
      return selector ? selector(state) : state;
    },
    { subscribe: vi.fn() },
  ),
}));
vi.mock('../../../services/vaultBackupInspection', () => ({ inspectVaultBackup: mocks.inspect }));
vi.mock('../../../services/vaultBackupFile', () => ({
  isEncryptedVaultBackup: () => true,
  openBackupFile: mocks.decrypt,
}));
vi.mock('../../../services/fileDownload', () => ({ downloadTextFile: mocks.download }));
vi.mock('../../../services/vaultBackup', () => ({
  UnreadableRecordsError: class extends Error {
    count = 2;
  },
  importVaultBackup: mocks.restore,
  drillVaultBackupRestore: mocks.drill,
  exportVaultBackupFile: mocks.exportFile,
  exportRecoverableVaultBackupFile: mocks.partial,
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.inspect.mockResolvedValue({ needsPassword: false });
  mocks.decrypt.mockImplementation(async (_file, credential) => ({
    value: { schemaVersion: 3, vault: {} },
    sourcePassword: credential + '-unwrapped',
  }));
  mocks.drill.mockResolvedValue({
    mode: 'merge',
    canRestore: true,
    importedCount: 0,
    totalAfter: 0,
    conflicts: [],
  });
  mocks.restore.mockResolvedValue({ mode: 'merge', importedCount: 0, restored: {} });
});
afterEach(cleanup);

describe('backup source password propagation', () => {
  it.each(['', 'source-key'])(
    'uses the same key through inspection, drill and restore (%s)',
    async (sourcePassword) => {
      if (sourcePassword) mocks.inspect.mockResolvedValueOnce({ needsPassword: true });
      const { container } = render(
        <AvatarReliabilityAssistant task="backup" onOpenDraft={vi.fn()} showToast={vi.fn()} />,
      );
      const file = new File(['{}'], 'backup.json', { type: 'application/json' });
      fireEvent.change(container.querySelector('input[type=file]')!, { target: { files: [file] } });
      await waitFor(() => expect(mocks.inspect).toHaveBeenCalledWith({}, ''));
      const key = sourcePassword || 'target-key';
      if (sourcePassword) {
        await waitFor(() => expect(screen.getByLabelText('备份密令')).toBeEnabled());
        fireEvent.change(screen.getByLabelText('备份密令'), { target: { value: sourcePassword } });
        fireEvent.click(screen.getByRole('button', { name: '检查备份' }));
        await waitFor(() =>
          expect(mocks.inspect).toHaveBeenCalledWith({ schemaVersion: 3, vault: {} }),
        );
      }
      await waitFor(() =>
        expect(mocks.drill).toHaveBeenCalledWith(
          { schemaVersion: 3, vault: {} },
          'merge',
          'account',
          key + '-unwrapped',
        ),
      );
      await waitFor(() =>
        expect(screen.getByRole('button', { name: '合并恢复' })).not.toBeDisabled(),
      );
      // Neither inspection nor the isolated drill may commit data.
      expect(mocks.restore).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: '合并恢复' }));
      await waitFor(() =>
        expect(mocks.restore).toHaveBeenCalledWith(
          { schemaVersion: 3, vault: {} },
          'merge',
          'account',
          key + '-unwrapped',
          false,
        ),
      );
      expect(mocks.decrypt).toHaveBeenCalledTimes(2);
      expect(mocks.decrypt).toHaveBeenNthCalledWith(1, {}, key);
      expect(mocks.decrypt).toHaveBeenNthCalledWith(2, {}, key);
    },
  );
});

it('offers partial backup only after an unreadable record error and an explicit click', async () => {
  const { UnreadableRecordsError } = await import('../../../services/vaultBackup');
  mocks.exportFile
    .mockRejectedValueOnce(new Error('下载失败'))
    .mockRejectedValueOnce(new UnreadableRecordsError(2));
  mocks.partial.mockResolvedValueOnce({ file: {}, skippedEntries: [{}, {}] });
  render(<AvatarReliabilityAssistant task="backup" onOpenDraft={vi.fn()} showToast={vi.fn()} />);
  const generate = screen.getByRole('button', { name: '生成备份' });
  fireEvent.click(generate);
  await screen.findByText('下载失败');
  expect(screen.queryByText('备份可读取的内容')).toBeNull();
  fireEvent.click(generate);
  const partial = await screen.findByText('备份可读取的内容');
  expect(screen.getByRole('alert')).toHaveTextContent('2 条记录');
  expect(mocks.download).not.toHaveBeenCalled();
  fireEvent.click(partial);
  await waitFor(() => expect(mocks.download).toHaveBeenCalledTimes(1));
});

it('blocks conflicts and checks again on mode change before allowing confirmed replacement', async () => {
  mocks.drill
    .mockResolvedValueOnce({ mode: 'merge', canRestore: false, conflicts: ['冲突'] })
    .mockResolvedValueOnce({
      mode: 'replace',
      canRestore: false,
      onlyDeletedItems: true,
      resurrectionCount: 1,
    });
  const { container } = render(
    <AvatarReliabilityAssistant task="backup" onOpenDraft={vi.fn()} showToast={vi.fn()} />,
  );
  fireEvent.change(container.querySelector('input[type=file]')!, {
    target: { files: [new File(['{}'], 'test.json')] },
  });
  await screen.findByText(/资料存在冲突/);
  expect(screen.getByRole('button', { name: '合并恢复' })).toBeDisabled();
  fireEvent.click(screen.getByRole('radio', { name: /替换恢复/ }));
  const deleted = await screen.findByRole('checkbox', { name: /此前已删除/ });
  const submit = screen.getByRole('button', { name: '替换恢复' });
  expect(submit).toBeDisabled();
  fireEvent.click(deleted);
  expect(submit).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox', { name: /确认用备份替换/ }));
  expect(submit).toBeEnabled();
  expect(mocks.restore).not.toHaveBeenCalled();
});
