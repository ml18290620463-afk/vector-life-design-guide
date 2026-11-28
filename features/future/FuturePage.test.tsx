import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { clear } from 'idb-keyval';
import { FuturePage } from './FuturePage';
import { readFutureSnapshot, recordActionPractice, saveFutureAction, saveGoal } from '../../services/futureRepository';

beforeEach(async () => {
  await clear(); localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});
afterEach(() => cleanup());
const mount = async () => {
  render(<FuturePage entries={[]} onSelectEntry={vi.fn()} />);
  await screen.findByRole('tablist', { name: '未来方向' });
  await waitFor(() => expect(screen.queryByText('正在读取…')).toBeNull());
};
const authorize = async () => {
  const choice = await screen.findByRole('button', { name: /^仅自己可见/ });
  fireEvent.click(choice);
};
describe('Future page', () => {
  it('shows three quiet sections and one creation action', async () => {
    await mount();
    const tabs = screen.getByRole('tablist', { name: '未来方向' });
    expect(within(tabs).getAllByRole('tab')).toHaveLength(3);
    expect(within(tabs).getByRole('tab', { name: '进行中' })).toBeVisible();
    expect(within(tabs).getByRole('tab', { name: '酝酿中' })).toBeVisible();
    expect(within(tabs).getByRole('tab', { name: '已归档' })).toBeVisible();
    expect(screen.getByRole('button', { name: '+ 新方向' })).toBeVisible();
  });
  it('creates a direction from the minimal editor', async () => {
    await mount();
    fireEvent.click(screen.getByRole('button', { name: '+ 新方向' }));
    const dialog = screen.getByRole('dialog', { name: '新建方向' });
    await waitFor(() => expect(within(dialog).getByRole('button', { name: '确定' })).toBeEnabled());
    fireEvent.change(within(dialog).getByLabelText('我想推进什么？'), { target: { value: '完成登山计划' } });
    fireEvent.change(within(dialog).getByLabelText('最小的第一步是什么？'), { target: { value: '选一条路线' } });
    fireEvent.click(within(dialog).getByRole('button', { name: '确定' }));
    await authorize();
    await waitFor(async () => {
      const snapshot = await readFutureSnapshot();
      expect(snapshot.state.goals.some((goal) => goal.title === '完成登山计划')).toBe(true);
      expect(snapshot.actions.some((action) => action.title === '选一条路线')).toBe(true);
    });
  });
  it('records a step in place and renders legacy feedback in one stream', async () => {
    const goal = await saveGoal({ title: '读书', status: 'active', tags: [], measurement: { kind: 'narrative' } });
    const action = await saveFutureAction({ title: '读一页', goalId: goal.id, status: 'pending' });
    await recordActionPractice({ actionId: action.id, expectedActionRevision: action.revision ?? 0, occurredOn: '2026-11-26', status: 'partial', nextStep: 'continue', note: '旧反馈' });
    await mount();
    fireEvent.click(screen.getByRole('button', { name: '读书' }));
    expect(within(screen.getByRole('region', { name: '进展记录' })).getByText('旧反馈')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: '返回' }));
    fireEvent.click(screen.getByRole('button', { name: '遇到阻力' }));
    expect(screen.getByRole('button', { name: '太累了' })).toBeVisible();
    expect(screen.getByRole('button', { name: '把这一步拆小' })).toBeVisible();
  });
  it('requires a terminal dialog before archiving a goal', async () => {
    const goal = await saveGoal({ title: '完成课程', status: 'active', tags: [], measurement: { kind: 'narrative' } });
    await mount();
    fireEvent.click(screen.getByRole('button', { name: goal.title }));
    fireEvent.click(screen.getByRole('button', { name: '完成目标' }));
    expect(screen.getByRole('dialog', { name: '完成目标' })).toBeVisible();
    expect((await readFutureSnapshot()).state.goals.find((row) => row.id === goal.id)?.status).toBe('active');
    fireEvent.click(screen.getByRole('button', { name: '确认完成' }));
    await authorize();
    await waitFor(async () => expect((await readFutureSnapshot()).state.goals.find((row) => row.id === goal.id)?.status).toBe('completed'));
  });
  it('finishes a linked step before confirming the goal terminal state', async () => {
    const goal = await saveGoal({ title: '完成阅读计划', status: 'active', tags: [], measurement: { kind: 'narrative' } });
    const action = await saveFutureAction({ title: '读完最后一章', goalId: goal.id, status: 'pending' });
    await mount();
    fireEvent.click(screen.getByRole('button', { name: goal.title }));
    fireEvent.click(screen.getByRole('button', { name: '完成这一步' }));
    await authorize();
    await waitFor(async () => {
      const snapshot = await readFutureSnapshot();
      expect(snapshot.actions.find((row) => row.id === action.id)?.status).toBe('completed');
    });
    fireEvent.click(screen.getByRole('button', { name: '完成目标' }));
    fireEvent.click(screen.getByRole('button', { name: '确认完成' }));
    await authorize();
    await waitFor(async () => expect((await readFutureSnapshot()).state.goals.find((row) => row.id === goal.id)?.status).toBe('completed'));
  });
});
