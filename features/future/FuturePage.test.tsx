import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { clear } from 'idb-keyval';
import { FuturePage } from './FuturePage';
import { readFutureSnapshot, saveDirection } from '../../services/futureRepository';
beforeEach(async () => {
  await clear();
  localStorage.clear();
});
afterEach(cleanup);
it('keeps direction and progress separate, records events, completes and restores an archive', async () => {
  await saveDirection({ title: '阅读', aiVisibility: 'private', nextStep: '第一章' });
  const reflect = vi.fn();
  render(<FuturePage entries={[]} onSelectEntry={vi.fn()} onReflectInPast={reflect} />);
  fireEvent.click(await screen.findByRole('button', { name: '+ 卡点' }));
  expect(screen.getAllByRole('textbox')).toHaveLength(1);
  const input = screen.getByRole('textbox');
  fireEvent.change(input, { target: { value: '感觉焦虑' } });
  fireEvent.submit(input.closest('form')!);
  await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull());
  expect((await readFutureSnapshot()).state.events.at(-1)).toMatchObject({
    kind: 'obstacle',
    blockerType: 'emotion',
  });
  fireEvent.click(screen.getByRole('button', { name: '✓ 完成' }));
  await screen.findByRole('textbox');
  fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' });
  fireEvent.click(screen.getByRole('tab', { name: '定向' }));
  expect((await readFutureSnapshot()).state.events.at(-1)).toMatchObject({
    kind: 'advance',
    content: '第一章',
  });
  expect(screen.getByRole('article', { name: '阅读' })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: '阅读' }));
  fireEvent.change(screen.getByLabelText('下一步行动'), { target: { value: '第二章' } });
  fireEvent.click(screen.getByRole('button', { name: '保存行动' }));
  await waitFor(() => expect(screen.getByRole('region', { name: '推进' })).toBeVisible());
  expect((await readFutureSnapshot()).state.events.at(-1)).toMatchObject({
    kind: 'pivot',
    nextStep: '第二章',
  });
  fireEvent.click(screen.getByRole('tab', { name: '定向' }));
  fireEvent.click(screen.getByText('···'));
  fireEvent.click(screen.getByRole('button', { name: '暂停' }));
  await waitFor(() => expect(screen.queryByRole('article')).toBeNull());
  fireEvent.click(screen.getByRole('button', { name: '已归档' }));
  expect(screen.getByRole('article', { name: '阅读' })).toBeVisible();
  fireEvent.click(screen.getByText('···'));
  fireEvent.click(screen.getByRole('button', { name: '恢复进行' }));
  await waitFor(() => expect(screen.queryByRole('article')).toBeNull());
  fireEvent.click(screen.getByRole('button', { name: '进行中' }));
  fireEvent.click(screen.getByRole('tab', { name: '推进' }));
  expect(screen.getByRole('region', { name: '推进' })).toBeVisible();
  expect(reflect).not.toHaveBeenCalled();
  expect((await readFutureSnapshot()).state.directions[0].aiVisibility).toBe('private');
});
it('atomically creates an optional first action and does not duplicate an unchanged action', async () => {
  const d = await saveDirection({ title: '写作', aiVisibility: 'private', nextStep: '写提纲' });
  expect(d.currentStep?.text).toBe('写提纲');
  await saveDirection(
    { id: d.id, title: '写作', aiVisibility: 'private', nextStep: '写提纲' },
    d.updatedAt,
  );
  expect((await readFutureSnapshot()).state.events).toHaveLength(1);
});

it('defaults to direction without an action and guides back from empty progress', async () => {
  await saveDirection({ title: '写作', aiVisibility: 'allowed' });
  render(<FuturePage entries={[]} onSelectEntry={vi.fn()} />);
  await screen.findByRole('article', { name: '写作' });
  expect(screen.getByRole('tab', { name: '定向' })).toHaveAttribute('aria-selected', 'true');
  fireEvent.click(screen.getByRole('tab', { name: '推进' }));
  expect(screen.queryByRole('article')).toBeNull();
  expect(screen.queryByRole('button', { name: '已归档' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '前往定向设定行动' }));
  expect(screen.getByRole('article', { name: '写作' })).toBeVisible();
});
it('completes an action and accepts the next action inline', async () => {
  await saveDirection({ title: '阅读', aiVisibility: 'allowed', nextStep: '第一章' });
  render(<FuturePage entries={[]} onSelectEntry={vi.fn()} />);
  fireEvent.click(await screen.findByRole('button', { name: '✓ 完成' }));
  const input = await screen.findByRole('textbox');
  fireEvent.change(input, { target: { value: '第二章' } });
  fireEvent.submit(input.closest('form')!);
  await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull());
  expect((await readFutureSnapshot()).state.directions[0].currentStep?.text).toBe('第二章');
  expect(screen.getByText(/设定行动 · 第二章/)).toBeVisible();
});
