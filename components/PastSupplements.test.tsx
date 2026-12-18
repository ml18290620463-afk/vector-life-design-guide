import 'fake-indexeddb/auto';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { clear, get, set } from 'idb-keyval';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { DiaryEntry } from '../types';
import { SecurityService } from '../services/securityService';
import { PastSupplements } from './PastSupplements';

const entry: DiaryEntry = {
  id: 'entry-1',
  title: '记录',
  content: '原文',
  createdAt: 1,
  isLocked: false,
  tags: [],
};
const key = 'past-supplement-draft:entry-1';

beforeEach(async () => {
  await clear();
});
afterEach(() => vi.restoreAllMocks());

it('keeps an encrypted draft intact until its password is available', async () => {
  const encrypted = await SecurityService.encrypt('后来的想法', 'secret');
  await set(key, { content: encrypted, encrypted: true });
  const onAppend = vi.fn().mockResolvedValue(undefined);
  const { rerender } = render(<PastSupplements entry={entry} language="zh" onAppend={onAppend} />);
  fireEvent.click(screen.getByRole('button', { name: '补充' }));
  expect(screen.getByRole('textbox', { name: '补充内容' })).toHaveProperty('disabled', true);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 450));
  });
  expect(await get(key)).toEqual({ content: encrypted, encrypted: true });
  rerender(
    <PastSupplements entry={entry} language="zh" onAppend={onAppend} draftPassword="secret" />,
  );
  await waitFor(() =>
    expect(screen.getByRole('textbox', { name: '补充内容' })).toHaveProperty('value', '后来的想法'),
  );
  fireEvent.click(screen.getByRole('button', { name: '保存' }));
  await waitFor(() =>
    expect(onAppend).toHaveBeenCalledWith(entry.id, '后来的想法', expect.any(String), 'private'),
  );
  await waitFor(async () => expect(await get(key)).toBeUndefined());
});

it('recovers a plain draft after remount and preserves it on failed save', async () => {
  const onAppend = vi.fn().mockRejectedValue(new Error('保存失败'));
  const first = render(<PastSupplements entry={entry} language="zh" onAppend={onAppend} />);
  fireEvent.click(screen.getByRole('button', { name: '补充' }));
  await waitFor(() =>
    expect(screen.getByRole('textbox', { name: '补充内容' })).toHaveProperty('disabled', false),
  );
  fireEvent.change(screen.getByRole('textbox', { name: '补充内容' }), {
    target: { value: '待补充的事实' },
  });
  await waitFor(async () => expect(await get(key)).toMatchObject({ content: '待补充的事实' }));
  expect(screen.queryByRole('status')).toBeNull();
  expect(screen.getByText('放弃草稿')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '保存' }));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveProperty('textContent', '保存失败'));
  first.unmount();
  render(<PastSupplements entry={entry} language="zh" onAppend={onAppend} />);
  fireEvent.click(screen.getByRole('button', { name: '补充' }));
  await waitFor(() =>
    expect(screen.getByRole('textbox', { name: '补充内容' })).toHaveProperty(
      'value',
      '待补充的事实',
    ),
  );
});

it('inherits current access, cancels permission edits and submits the supplement only once', async () => {
  const onAppend = vi.fn().mockResolvedValue(undefined);
  const onChangeAIVisibility = vi.fn();
  render(
    <PastSupplements
      entry={{ ...entry, aiVisibility: 'allowed' }}
      language="zh"
      onAppend={onAppend}
      onChangeAIVisibility={onChangeAIVisibility}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: '补充' }));
  const input = screen.getByRole('textbox');
  await waitFor(() => expect(input).toHaveProperty('disabled', false));
  expect(screen.getByRole('checkbox', { name: '允许 AI 可见' })).toHaveProperty('checked', true);
  expect(screen.getByRole('button', { name: '保存并允许 AI 可见' })).toHaveProperty(
    'disabled',
    true,
  );
  fireEvent.change(input, { target: { value: '后来' } });
  fireEvent.click(screen.getByRole('checkbox', { name: '允许 AI 可见' }));
  fireEvent.click(screen.getByRole('button', { name: '关闭' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(onChangeAIVisibility).not.toHaveBeenCalled();
  expect(onAppend).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: '补充' }));
  expect(screen.getByRole('textbox')).toHaveProperty('value', '后来');
  expect(screen.getByRole('checkbox', { name: '允许 AI 可见' })).toHaveProperty('checked', true);
  const save = screen.getByRole('button', { name: '保存并允许 AI 可见' });
  fireEvent.click(save);
  fireEvent.click(save);
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(onAppend).toHaveBeenCalledTimes(1);
  expect(onAppend).toHaveBeenCalledWith(entry.id, '后来', expect.any(String), 'allowed');
});

it('changes access separately only after explicit confirmation', async () => {
  const change = vi.fn().mockResolvedValue(undefined);
  render(<PastSupplements entry={entry} language="zh" onChangeAIVisibility={change} />);
  fireEvent.click(screen.getByRole('button', { name: '仅自己可见' }));
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(screen.getByRole('button', { name: '保存' })).toHaveProperty('disabled', true);
  fireEvent.click(screen.getByRole('checkbox', { name: '允许 AI 可见' }));
  expect(change).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: '保存并允许 AI 可见' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(change).toHaveBeenCalledWith(entry.id, 'allowed');
});

it('flushes a quick close, resets unsaved access and discards only after confirmation', async () => {
  const append = vi.fn();
  const view = render(<PastSupplements entry={entry} language="zh" onAppend={append} />);
  const open = () => fireEvent.click(screen.getByRole('button', { name: '补充' }));
  open();
  await waitFor(() => expect(screen.getByRole('textbox')).toHaveProperty('disabled', false));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: '待补充' } });
  fireEvent.click(screen.getByRole('checkbox', { name: '允许 AI 可见' }));
  fireEvent.keyDown(document, { key: 'Escape' });
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(await get(key)).toMatchObject({ content: '待补充', encrypted: false });
  view.unmount();
  render(<PastSupplements entry={entry} language="zh" onAppend={append} />);
  open();
  await waitFor(() => expect(screen.getByRole('textbox')).toHaveProperty('value', '待补充'));
  expect(screen.getByRole('checkbox', { name: '允许 AI 可见' })).toHaveProperty('checked', false);
  fireEvent.click(screen.getByText('放弃草稿'));
  fireEvent.click(screen.getByRole('dialog').parentElement!);
  expect(screen.getByRole('textbox')).toHaveProperty('value', '待补充');
  fireEvent.click(screen.getByRole('dialog').parentElement!);
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  vi.useFakeTimers();
  try {
    open();
    expect(screen.getByRole('status')).toHaveProperty('textContent', '已恢复草稿');
    act(() => vi.advanceTimersByTime(3000));
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByRole('textbox')).toHaveProperty('value', '待补充');
    expect(document.activeElement).toBe(screen.getByRole('textbox'));
  } finally {
    vi.useRealTimers();
  }
  fireEvent.click(screen.getByText('放弃草稿'));
  fireEvent.click(screen.getByText('确认放弃'));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(await get(key)).toBeUndefined();
  expect(append).not.toHaveBeenCalled();
});
