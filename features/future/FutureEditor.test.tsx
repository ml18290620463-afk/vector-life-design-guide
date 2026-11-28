import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { clear } from 'idb-keyval';
import { FutureEditor } from './FutureEditor';
import type { FutureState, Goal } from '../../types/future';

const state: FutureState = { schemaVersion: 1, revision: 0, visions: [], goals: [], items: [], events: [], revisions: [], closures: [], receipts: [] };
const legacyGoal: Goal = { id: 'old', title: '旧方向', status: 'active', measurement: { kind: 'quantity', target: 10, unit: '次', precision: 0, distinctItems: true }, tags: ['旧标签'], revision: 1, createdAt: 1, updatedAt: 1 };
beforeEach(async () => {
  await clear();
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const mount = (goal?: Goal) => {
  const submit = vi.fn(async (_data: FormData) => true);
  render(<FutureEditor editor={{ kind: 'goal', value: goal }} state={state} opener={null} close={vi.fn()} busy={false} notice="" submit={submit} />);
  return { submit, dialog: screen.getByRole('dialog') };
};
describe('Future editor', () => {
  it('starts with two fields and hides optional settings', async () => {
    const { dialog } = mount();
    await waitFor(() => expect(within(dialog).getByRole('button', { name: '确定' })).toBeEnabled());
    expect(within(dialog).getByLabelText('我想推进什么？')).toBeVisible();
    expect(within(dialog).getByLabelText('最小的第一步是什么？')).toBeVisible();
    expect(within(dialog).queryByLabelText('希望完成的日期')).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: /补充衡量标准或背景/ }));
    expect(within(dialog).getByLabelText('希望完成的日期')).toBeVisible();
  });
  it('preserves legacy quantity and tags in the optional drawer', async () => {
    const { dialog } = mount(legacyGoal);
    fireEvent.click(within(dialog).getByRole('button', { name: /补充衡量标准或背景/ }));
    expect(within(dialog).getByText(/10 次/)).toBeVisible();
    expect(within(dialog).getByText(/旧标签/)).toBeVisible();
    expect(within(dialog).getByLabelText('方向状态')).toHaveValue('active');
    expect(within(dialog).queryByRole('option', { name: '已完成' })).toBeNull();
  });
  it('submits the two-field creation without a blocking word limit', async () => {
    const { dialog, submit } = mount();
    await waitFor(() => expect(within(dialog).getByRole('button', { name: '确定' })).toBeEnabled());
    fireEvent.change(within(dialog).getByLabelText('我想推进什么？'), { target: { value: '开始写一本书' } });
    fireEvent.click(within(dialog).getByRole('button', { name: '确定' }));
    await waitFor(() => expect(submit).toHaveBeenCalledOnce());
    expect((submit.mock.calls[0][0] as FormData).get('title')).toBe('开始写一本书');
  });
});
