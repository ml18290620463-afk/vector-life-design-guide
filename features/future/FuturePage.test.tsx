import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { clear } from 'idb-keyval';
import { loadFutureDrafts } from '../../services/futureDraftRepository';
import { FuturePage } from './FuturePage';
import { futureCopy } from './futureCopy';
import {
  readFutureSnapshot,
  createProgress,
  updateProgress,
  saveDirection,
  setDirectionStatus,
  completeCurrentStep,
  followUpCompletion,
  recordAdvance,
  editDirectionNote,
  adjustCurrentStep,
} from '../../services/futureRepository';
beforeEach(async () => {
  await clear();
  localStorage.clear();
});
afterEach(cleanup);
const button = (name: string) => screen.getByRole('button', { name });
const click = async (name: string) => {
  await waitFor(() => expect(button(name)).toBeEnabled());
  fireEvent.click(button(name));
};
const change = (field: HTMLElement, value: string) =>
  fireEvent.change(field, { target: { value } });
async function setStatus(title: string, value: string) {
  const field = await screen.findByRole('combobox', { name: title + ' · 状态' });
  await waitFor(() => expect(field).toHaveAttribute('aria-disabled', 'false'));
  change(field, value);
  await waitFor(() => {
    expect(field).toHaveValue(value);
    expect(field).toHaveAttribute('aria-disabled', 'false');
  });
}
async function fillEditor(value: string, action: string) {
  const input = await screen.findByRole('dialog');
  const field = input.querySelector<HTMLElement>('[name="text"]')!;
  await waitFor(() => expect(field).toBeEnabled());
  change(field, value);
  await click(action);
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
}
it('does not silently drop a stale source or overwrite an unrelated progress draft', async () => {
  const view = render(
    <FuturePage
      entries={[]}
      principles={[]}
      initialActionContext={{ target: 'progress', principleId: 'stale', rationale: '先确认' }}
      onSelectEntry={vi.fn()}
    />,
  );
  const input = await screen.findByRole('textbox', { name: '推进名称' });
  await waitFor(() => expect(input).toBeEnabled());
  change(input, '安排访谈');
  await click('保存');
  expect(await screen.findByRole('alert')).toHaveTextContent('原则已变更');
  expect(input).toHaveValue('安排访谈');
  expect((await readFutureSnapshot()).state.progress ?? []).toHaveLength(0);
  expect((await loadFutureDrafts()).drafts['v2:progress:principle:stale']).toBeUndefined();
  await click('放弃修改');
  await click('确认放弃');
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  view.unmount();
  render(<FuturePage entries={[]} onSelectEntry={vi.fn()} />);
  fireEvent.click(await screen.findByRole('tab', { name: '推进' }));
  await click('新建推进');
  await waitFor(() => expect(screen.getByLabelText('推进名称')).toBeEnabled());
  expect(screen.getByLabelText('推进名称')).toHaveValue('');
});

it('keeps direction and progress separate and restores a paused direction', async () => {
  await saveDirection({ title: '阅读', aiVisibility: 'private', nextStep: '第一章' });
  const reflect = vi.fn();
  render(<FuturePage entries={[]} onSelectEntry={vi.fn()} onReflectInPast={reflect} />);
  await click('第一章');
  change(screen.getByRole('textbox'), '写了一半');
  await click('阅读');
  expect(button('第一章')).toBeVisible();
  expect(screen.queryByRole('textbox')).toBeNull();
  await click('返回');
  expect(screen.getByRole('textbox')).toHaveValue('写了一半');
  change(screen.getByRole('textbox'), '');
  await click('管理推进');
  await click('结束推进');
  await waitFor(() => expect(screen.queryByText('第一章')).toBeNull());
  await click('行动历史');
  fireEvent.click(screen.getByRole('button', { name: /第一章/ }));
  await click('管理推进');
  expect(screen.queryByRole('button', { name: '提炼原则' })).toBeNull();
  expect(screen.queryByRole('button', { name: '进展操作' })).toBeNull();
  expect(reflect).not.toHaveBeenCalled();
  await click('管理推进');
  await click('阅读');
  await click('管理定向');
  expect(button('编辑定向')).toBeVisible();
  expect(screen.queryByRole('button', { name: '暂停' })).toBeNull();
  await click('管理定向');
  await click('返回');
  await click('返回');
  await click('返回');
  fireEvent.click(screen.getByRole('tab', { name: '定向' }));
  await setStatus('阅读', 'paused');
  expect(screen.queryByText('选择，赋予时间方向。')).toBeNull();
  await setStatus('阅读', 'active');
  expect((await readFutureSnapshot()).state.directions[0]).toMatchObject({
    status: 'active',
    aiVisibility: 'private',
  });
});
it('orders all directions by creation date across edits and filters, and keeps progress independent of direction status', async () => {
  const now = vi.spyOn(Date, 'now');
  try {
    for (const [title, status, day] of [
      ['画画', 'completed', 1],
      ['阅读', 'active', 2],
      ['跑步', 'paused', 3],
      ['游泳', 'abandoned', 4],
    ] as const) {
      now.mockReturnValue(new Date(2026, 11, day, 12).getTime());
      const d = await saveDirection({ title, aiVisibility: 'private', nextStep: title + '行动' });
      if (status !== 'active') await setDirectionStatus(d.id, status);
    }
  } finally {
    now.mockRestore();
  }
  render(<FuturePage entries={[]} onSelectEntry={vi.fn()} />);
  await screen.findByRole('article', { name: '阅读行动' });
  expect(screen.getAllByRole('article')).toHaveLength(4);
  fireEvent.click(screen.getByRole('tab', { name: '定向' }));
  const titles = () => screen.getAllByRole('article').map((row) => row.getAttribute('aria-label'));
  expect(titles()).toEqual(['游泳', '跑步', '阅读', '画画']);
  expect(button('跑步')).toHaveAccessibleDescription('2026.12.03');
  await setStatus('跑步', 'active');
  await click('跑步');
  await click('管理定向');
  await click('编辑定向');
  await fillEditor('晨跑', '保存');
  await click('返回');
  expect(titles()).toEqual(['游泳', '晨跑', '阅读', '画画']);
  expect(button('晨跑')).toHaveAccessibleDescription('2026.12.03');
  const filter = screen.getByRole('combobox', { name: '按状态筛选' });
  change(filter, 'active');
  expect(titles()).toEqual(['晨跑', '阅读']);
  change(filter, 'paused');
  expect(screen.queryByRole('article')).toBeNull();
  await click('显示全部定向');
  expect(filter).toHaveValue('all');
  expect(titles()).toHaveLength(4);
  fireEvent.click(screen.getByRole('tab', { name: '推进' }));
  expect(button('跑步行动')).toBeVisible();
  expect(screen.getAllByRole('article')).toHaveLength(4);
});
it('retains abandoned directions until permanent deletion is confirmed', async () => {
  const d = await saveDirection({ title: '写作', aiVisibility: 'private', nextStep: '写提纲' });
  await completeCurrentStep(d.id);
  render(<FuturePage entries={[]} onSelectEntry={vi.fn()} />);
  await setStatus('写作', 'abandoned');
  expect((await readFutureSnapshot()).state.directions[0].status).toBe('abandoned');
  await click('写作');
  await click('管理定向');
  await click('删除定向');
  expect(screen.getByRole('dialog')).toHaveTextContent('定向「写作」');
  await click('取消');
  expect((await readFutureSnapshot()).state.directions).toHaveLength(1);
  await click('管理定向');
  await click('删除定向');
  await click('彻底删除');
  await screen.findByText('选择，赋予时间方向。');
  expect((await readFutureSnapshot()).state).toMatchObject({ directions: [], events: [] });
  expect(screen.queryByText('已放弃')).toBeNull();
});
it.each(['zh', 'en'] as const)(
  'does not delete a direction renamed after confirmation opened (%s)',
  async (language) => {
    const c = futureCopy[language];
    const d = await saveDirection({ title: '学游泳', aiVisibility: 'private' });
    const item = await createProgress('换气', [d.id], '游了五十米');
    render(
      <FuturePage language={language} entries={[]} onSelectEntry={vi.fn()} initialGoalId={d.id} />,
    );
    await click(c.manageDirection);
    await click(c.removeDirection);
    await act(async () => {
      await saveDirection({ ...d, title: '准备冬泳' }, d.updatedAt);
    });
    expect(screen.getByRole('dialog')).toHaveTextContent('学游泳');
    await click(c.remove);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      language === 'zh' ? '定向已变更' : 'This direction changed',
    );
    await click(c.cancel);
    await screen.findByRole('heading', { name: '准备冬泳' });
    expect(screen.queryByRole('alert')).toBeNull();
    expect((await readFutureSnapshot()).state.progress).toEqual([item]);
  },
);
it('keeps both editors and links separate when moving between a direction and its work', async () => {
  const d = await saveDirection({ title: '学游泳', aiVisibility: 'allowed' });
  const item = await createProgress('练习换气', [d.id], '游了五十米');
  render(<FuturePage entries={[]} onSelectEntry={vi.fn()} initialGoalId={d.id} />);
  await click('管理定向');
  expect(screen.getByRole('group', { name: '管理定向' })).toHaveAccessibleDescription('学游泳');
  expect(screen.queryByRole('button', { name: '补充初衷' })).toBeNull();
  await click('编辑定向');
  const dialog = screen.getByRole('dialog');
  expect(dialog.querySelectorAll('input, textarea')).toHaveLength(2);
  const why = screen.getByLabelText('初衷（选填）');
  await waitFor(() => expect(why).toBeEnabled());
  change(why, '想在水里更放松');
  await click('保存');
  // The saved text can render behind the editor while its draft is still being cleared.
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  await screen.findByText('想在水里更放松');
  await click('练习换气');
  await click('管理推进');
  await click('删除推进');
  expect(screen.getByRole('dialog')).toHaveTextContent('「练习换气」和全部进展');
  await click('取消');
  expect(button('管理推进')).toHaveFocus();
  await click('管理推进');
  await click('结束推进');
  const linked = await screen.findByRole('button', { name: /练习换气.*已结束/ });
  await waitFor(() => expect(linked).toHaveFocus());
  expect(screen.getByRole('heading')).toHaveTextContent('学游泳');
  fireEvent.click(linked);
  await click('管理推进');
  await click('恢复推进');
  await screen.findByRole('button', { name: '练习换气' });
  await click('练习换气');
  await click('管理推进');
  await click('删除推进');
  await click('彻底删除');
  await screen.findByRole('heading', { name: '学游泳' });
  await waitFor(() => expect(button('返回')).toHaveFocus());
  const { state } = await readFutureSnapshot();
  expect(state.directions).toEqual([
    { ...d, why: '想在水里更放松', updatedAt: expect.any(Number) },
  ]);
  expect(state.progress?.some((p) => p.id === item.id)).toBe(false);
});
it('edits a free-form update in place and only previews the latest note', async () => {
  await saveDirection({ title: '阅读', aiVisibility: 'private', nextStep: '读第一章' });
  render(<FuturePage entries={[]} onSelectEntry={vi.fn()} />);
  await click('读第一章');
  const input = screen.getByRole('textbox', { name: '更新进展' });
  change(input, '  ');
  expect(button('更新进展')).toBeDisabled();
  for (const text of ['今天读了两页', '感觉焦虑']) {
    change(input, text);
    await click('更新进展');
    await screen.findByRole('button', { name: '进展操作', description: text });
    await waitFor(() => expect(input).toHaveValue(''));
  }
  const original = (await readFutureSnapshot()).state.progress![0];
  const note = original.notes[0];
  expect(note).toMatchObject({ kind: 'obstacle', blockerType: 'emotion' });
  fireEvent.click(screen.getByRole('button', { name: '进展操作', description: '感觉焦虑' }));
  await click('修改进展');
  await fillEditor('改成每天读两页', '保存');
  const { state } = await readFutureSnapshot();
  expect(state.progress![0].notes).toHaveLength(2);
  expect(state.progress![0].notes[0]).toMatchObject({
    id: note.id,
    createdAt: note.createdAt,
    kind: 'pivot',
    content: '改成每天读两页',
  });
  expect(state.progress![0].notes[0]?.blockerType).toBeUndefined();
  expect(state.directions[0].currentStep).toBeNull();
  await expect(
    updateProgress(original, { kind: 'edit', id: note.id, text: '旧页面的改动' }),
  ).rejects.toThrow('已变更');
  await click('返回');
  expect(screen.queryByText('今天读了两页')).toBeNull();
  expect(screen.getByText('改成每天读两页')).toBeVisible();
});
it('rejects changes to system events and stale actions', async () => {
  const d = await saveDirection({ title: '阅读', aiVisibility: 'private', nextStep: '读第一章' });
  const title = (await readFutureSnapshot()).state.events[0];
  await expect(editDirectionNote(d, title, '修改')).rejects.toThrow('已更新');
  await adjustCurrentStep(d.id, '写笔记', d.currentStep);
  await expect(completeCurrentStep(d.id, undefined, d.currentStep)).rejects.toThrow('已更新');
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

it('defaults to direction without an action and starts an action from empty progress', async () => {
  await saveDirection({ title: '写作', aiVisibility: 'allowed' });
  render(<FuturePage entries={[]} onSelectEntry={vi.fn()} />);
  await screen.findByRole('article', { name: '写作' });
  expect(screen.getByRole('tab', { name: '定向' })).toHaveAttribute('aria-selected', 'true');
  fireEvent.click(screen.getByRole('tab', { name: '推进' }));
  expect(screen.queryByRole('article')).toBeNull();
  expect(screen.queryByRole('button', { name: '已归档' })).toBeNull();
  await click('新建推进');
  await fillEditor('写提纲', '保存');
  await act(async () =>
    expect((await readFutureSnapshot()).state.progress![0].directionIds).toEqual([]),
  );
  expect(button('写提纲')).toBeVisible();
});
it('offers a single create button in the empty active view', async () => {
  render(<FuturePage entries={[]} onSelectEntry={vi.fn()} />);
  await waitFor(() => expect(screen.getByRole('button', { name: '+ 新建定向' })).toBeEnabled());
  expect(screen.getAllByRole('button', { name: '+ 新建定向' })).toHaveLength(1);
});
it('reflects only the chosen update, including earlier updates on ended work', async () => {
  const original = await createProgress('阅读计划', [], '读完第一章');
  const progress = await updateProgress(original, { kind: 'append', text: '读完第二章' });
  const reflect = vi.fn();
  render(<FuturePage entries={[]} onSelectEntry={vi.fn()} onReflectInPast={reflect} />);
  await click('阅读计划');
  await click('管理推进');
  expect(screen.queryByRole('button', { name: '提炼原则' })).toBeNull();
  await click('管理推进');
  const choose = (description: string) =>
    fireEvent.click(screen.getByRole('button', { name: '进展操作', description }));
  choose('读完第二章');
  await click('提炼原则');
  await waitFor(() => expect(reflect).toHaveBeenCalledTimes(1));
  expect(reflect).toHaveBeenLastCalledWith(
    expect.objectContaining({
      practiceRecordId: progress.notes[0].id,
      result: '读完第二章',
      nextStep: 'continue',
    }),
  );
  await click('管理推进');
  await click('结束推进');
  await click('行动历史');
  fireEvent.click(screen.getByRole('button', { name: /阅读计划/ }));
  choose('读完第一章');
  expect(screen.queryByRole('button', { name: '修改进展' })).toBeNull();
  await click('提炼原则');
  await waitFor(() => expect(reflect).toHaveBeenCalledTimes(2));
  expect(reflect).toHaveBeenLastCalledWith(
    expect.objectContaining({
      practiceRecordId: original.notes[0].id,
      result: '读完第一章',
      nextStep: 'end',
    }),
  );
});

it('ends and restores an ongoing item with all updates', async () => {
  await saveDirection({ title: '阅读', aiVisibility: 'allowed', nextStep: '第一章' });
  render(<FuturePage entries={[]} onSelectEntry={vi.fn()} />);
  await click('第一章');
  change(screen.getByRole('textbox'), '写了一页笔记');
  await click('更新进展');
  await screen.findByText('写了一页笔记');
  await click('管理推进');
  await click('结束推进');
  await screen.findByRole('button', { name: '新建推进' });
  expect(screen.queryByText('写了一页笔记')).toBeNull();
  await click('行动历史');
  fireEvent.click(screen.getByRole('button', { name: /第一章/ }));
  expect(screen.getByText('写了一页笔记')).toBeVisible();
  expect(screen.queryByRole('textbox')).toBeNull();
  await click('管理推进');
  await click('恢复推进');
  await screen.findByRole('article', { name: '第一章' });
  await click('第一章');
  expect(screen.getByText('写了一页笔记')).toBeVisible();
});

it('preserves ordinary notes and effects on undo and rejects stale undo after a successor', async () => {
  const { id } = await saveDirection({
    title: '阅读',
    aiVisibility: 'private',
    nextStep: '第一章',
  });
  await recordAdvance(id, '做了笔记');
  await completeCurrentStep(id);
  const events = (await readFutureSnapshot()).state.events;
  expect(events.at(-2)?.completion).toBeUndefined();
  const done = events.at(-1)!;
  await followUpCompletion(id, done.id, { kind: 'effect', text: '理解了第一节' });
  await followUpCompletion(id, done.id, { kind: 'undo' });
  const restored = (await readFutureSnapshot()).state;
  expect(restored.directions[0].currentStep?.text).toBe('第一章');
  expect(restored.events.at(-1)?.content).toBe('理解了第一节');
  expect(restored.events.at(-1)?.completion).toBeUndefined();
  await completeCurrentStep(id);
  const latest = (await readFutureSnapshot()).state.events.at(-1)!;
  await followUpCompletion(id, latest.id, { kind: 'step', text: '第二章' });
  await expect(followUpCompletion(id, latest.id, { kind: 'undo' })).rejects.toThrow('已更新');
  expect((await readFutureSnapshot()).state.directions[0].currentStep?.text).toBe('第二章');
});

it('keeps earlier direction updates out of newly started actions', async () => {
  const d = await saveDirection({ title: '写作', aiVisibility: 'private' });
  await recordAdvance(d.id, '之前的想法');
  const before = (await readFutureSnapshot()).state.events[0];
  await adjustCurrentStep(d.id, '写提纲');
  const current = (await readFutureSnapshot()).state.directions[0];
  await expect(editDirectionNote(current, before, '改写')).rejects.toThrow('已更新');
  render(<FuturePage entries={[]} onSelectEntry={vi.fn()} />);
  await screen.findByRole('article', { name: '写提纲' });
  expect(screen.queryByText('之前的想法')).toBeNull();
  await click('行动历史');
  fireEvent.click(screen.getByText('早期更新 · 写作'));
  expect(screen.getByText('之前的想法')).toBeVisible();
});

it('confirms scope, edits tags after sending, reflects the committed update and restores compose drafts', async () => {
  await saveDirection({ title: '运动', aiVisibility: 'private', nextStep: '夜跑两公里' });
  const onReflectInPast = vi.fn();
  const { unmount } = render(
    <FuturePage entries={[]} onSelectEntry={vi.fn()} onReflectInPast={onReflectInPast} />,
  );
  await click('夜跑两公里');

  await click('管理推进');
  const scope = screen.getByRole('checkbox', { name: '允许分身参考' });
  expect(scope).not.toBeChecked();
  expect((await readFutureSnapshot()).state.progress?.[0]?.aiVisibility ?? 'private').toBe(
    'private',
  );
  fireEvent.click(scope);
  await waitFor(() => expect(screen.getByRole('checkbox', { name: '允许分身参考' })).toBeChecked());
  await click('管理推进');
  expect((await readFutureSnapshot()).state.progress![0].aiVisibility).toBe('allowed');
  expect((await readFutureSnapshot()).state.directions[0].aiVisibility).toBe('private');
  expect(screen.queryByRole('button', { name: '有效经验' })).toBeNull();
  const input = screen.getByRole('textbox', { name: '更新进展' });
  change(input, '提前摆好跑鞋最容易出门');
  await click('更新进展');
  await click('进展操作');
  await click('修改进展');
  await waitFor(() => expect(screen.getByRole('combobox', { name: '记录类型' })).toBeEnabled());
  change(screen.getByRole('combobox', { name: '记录类型' }), 'effective');
  const field = screen.getByRole('dialog').querySelector('textarea')!;
  change(field, '  提前摆好跑鞋，走了三十分钟。 ');
  await click('保存');
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(onReflectInPast).not.toHaveBeenCalled();
  await click('进展操作');
  await click('提炼原则');
  await waitFor(() => expect(onReflectInPast).toHaveBeenCalledTimes(1));
  const notes = (await readFutureSnapshot()).state.progress![0].notes;
  expect(notes).toHaveLength(1);
  expect(notes[0]).toMatchObject({
    kind: 'advance',
    effective: true,
    content: '提前摆好跑鞋，走了三十分钟。',
  });
  expect(onReflectInPast).toHaveBeenCalledWith(
    expect.objectContaining({
      actionTitle: '夜跑两公里',
      practiceRecordId: notes[0].id,
      result: notes[0].content,
      nextStep: 'continue',
    }),
  );
  await click('进展操作');
  await click('提炼原则');
  await waitFor(() => expect(onReflectInPast).toHaveBeenCalledTimes(2));

  change(screen.getByRole('textbox', { name: '更新进展' }), '未发出的复盘草稿');
  await waitFor(async () =>
    expect(
      Object.values((await loadFutureDrafts()).drafts).some(
        (d) => d.fields.text === '未发出的复盘草稿',
      ),
    ).toBe(true),
  );
  unmount();
  render(<FuturePage entries={[]} onSelectEntry={vi.fn()} onReflectInPast={onReflectInPast} />);
  await screen.findByText('草稿', { exact: true });
  expect(screen.queryByText('未发出的复盘草稿')).toBeNull();
  await click('夜跑两公里');
  await screen.findByDisplayValue('未发出的复盘草稿');
});

it('returns directly to the original list after following a cycle of linked directions and actions', async () => {
  const a = await saveDirection({ title: '写作计划', aiVisibility: 'private' });
  const b = await saveDirection({ title: '阅读计划', aiVisibility: 'private' });
  await createProgress('整理素材', [a.id, b.id], '首次整理');
  await createProgress('完成笔记', [a.id, b.id], '第一次笔记');
  render(<FuturePage entries={[]} principles={[]} onSelectEntry={vi.fn()} />);
  await screen.findByText('整理素材');
  fireEvent.click(screen.getByRole('tab', { name: '定向' }));
  for (const label of ['写作计划', '整理素材', '阅读计划', '完成笔记', '写作计划']) {
    fireEvent.click(await screen.findByText(label));
  }
  expect(button('管理定向')).toBeVisible();
  await click('返回');
  expect(screen.getByRole('tab', { name: '定向' })).toHaveAttribute('aria-selected', 'true');
  expect(screen.queryByRole('button', { name: '管理推进' })).toBeNull();
});

it('keeps back navigation and management boundaries clean for progress-first and direction-first flows', async () => {
  // 1. Progress-first: create progress without direction, link a new direction, round-trip back.
  const firstProgress = await createProgress('先做十分钟草稿', [], '写下三行提纲');
  const firstRender = render(<FuturePage entries={[]} principles={[]} onSelectEntry={vi.fn()} />);
  await screen.findByText('先做十分钟草稿');
  await click('先做十分钟草稿');
  expect(button('管理推进')).toBeVisible();
  expect(screen.queryByRole('button', { name: '管理定向' })).toBeNull();

  await click('关联定向');
  const linkDialog = within(screen.getByRole('dialog'));
  change(linkDialog.getByRole('textbox', { name: '新建定向' }), '持续写作');
  fireEvent.click(linkDialog.getByRole('button', { name: '保存' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

  await click('持续写作');
  expect(button('管理定向')).toBeVisible();
  expect(screen.queryByRole('button', { name: '管理推进' })).toBeNull();
  await click('返回');
  expect(button('管理推进')).toBeVisible();
  await click('返回');
  expect(screen.getByRole('tab', { name: '推进' })).toHaveAttribute('aria-selected', 'true');
  firstRender.unmount();

  // 2. Direction-first + ended action history cross-detail return without duplicate loop.
  await updateProgress(
    (await readFutureSnapshot()).state.progress!.find((p) => p.id === firstProgress.id)!,
    { kind: 'end' },
  );
  render(<FuturePage entries={[]} principles={[]} onSelectEntry={vi.fn()} />);
  await screen.findByRole('tab', { name: '定向' });
  fireEvent.click(screen.getByRole('tab', { name: '推进' }));
  await click('行动历史');
  await click('先做十分钟草稿');
  expect(button('管理推进')).toBeVisible();
  await click('持续写作');
  expect(button('管理定向')).toBeVisible();
  // Jumping back to the already-open ended action must collapse the stack rather than duplicate it.
  await click('先做十分钟草稿 已结束');
  expect(button('管理推进')).toBeVisible();
  await click('返回');
  expect(screen.getByRole('region', { name: '行动历史' })).toBeVisible();
  await click('返回');
  expect(screen.getByRole('tab', { name: '推进' })).toHaveAttribute('aria-selected', 'true');
});
