import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { clear } from 'idb-keyval';
import { FuturePage } from './FuturePage';
import {
  readFutureSnapshot,
  saveDirection,
  adjustCurrentStep,
} from '../../services/futureRepository';
beforeEach(async () => {
  await clear();
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
afterEach(cleanup);
it('completes the current step, silently classifies obstacles and archives without a forced Past dialog', async () => {
  const d = await saveDirection({ title: '阅读', aiVisibility: 'private' });
  await adjustCurrentStep(d.id, '第一章');
  const reflect = vi.fn();
  render(<FuturePage entries={[]} onSelectEntry={vi.fn()} onReflectInPast={reflect} />);
  fireEvent.click(await screen.findByRole('button', { name: '✓ 完成' }));
  await waitFor(async () =>
    expect(
      (await readFutureSnapshot()).state.events.some(
        (e) => e.kind === 'advance' && e.content === '第一章',
      ),
    ).toBe(true),
  );
  fireEvent.click(screen.getByRole('button', { name: '+ 记卡点' }));
  await waitFor(() => expect(screen.getByRole('button', { name: '保存' })).toBeEnabled());
  expect(screen.getAllByRole('textbox')).toHaveLength(1);
  fireEvent.change(screen.getByRole('textbox'), { target: { value: '感觉焦虑' } });
  fireEvent.click(screen.getByRole('button', { name: '保存' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect((await readFutureSnapshot()).state.events.at(-1)).toMatchObject({
    kind: 'obstacle',
    blockerType: 'emotion',
  });
  fireEvent.change(screen.getByLabelText('状态'), { target: { value: 'paused' } });
  await waitFor(() => expect(screen.queryByRole('article')).toBeNull());
  fireEvent.click(screen.getByRole('tab', { name: '已归档' }));
  expect(screen.getByRole('article', { name: '阅读' })).toBeVisible();
  expect(reflect).not.toHaveBeenCalled();
  expect(screen.queryByRole('dialog')).toBeNull();
});
