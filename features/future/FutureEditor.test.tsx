import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as drafts from '../../services/futureDraftRepository';
import { clear } from 'idb-keyval';
import { FutureEditor, type Editor } from './FutureEditor';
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
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
const mount = async (editor: Editor, succeeds = true) => {
  const submit = vi.fn(async (_data: FormData) => succeeds);
  const close = vi.fn();
  render(
    <FutureEditor
      editor={editor}
      language="zh"
      busy={false}
      notice=""
      submit={submit}
      close={close}
    />,
  );
  await waitFor(() => expect(screen.getByRole('button', { name: '保存' })).toBeEnabled());
  return { submit, close };
};
it('defaults to private and submits a minimal direction without OKR fields', async () => {
  const { submit, close } = await mount({ kind: 'direction' });
  expect(screen.queryByRole('switch')).toBeNull();
  expect(screen.getAllByRole('textbox')).toHaveLength(2);
  expect(screen.queryByText('希望完成的日期')).toBeNull();
  fireEvent.change(screen.getByLabelText('定向'), { target: { value: '写一本书' } });
  fireEvent.click(screen.getByRole('button', { name: '保存' }));
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
  expect(submit.mock.calls[0][0].get('text')).toBe('写一本书');
});
it('uses one progress field and keeps the editor open when persistence fails', async () => {
  const { submit, close } = await mount(
    {
      kind: 'note',
      event: { id: 'n', kind: 'advance', content: '正在读', createdAt: 1 },
      item: {
        id: 'd',
        title: '方向',
        directionIds: [],
        notes: [],
        aiVisibility: 'private',
        createdAt: 1,
        updatedAt: 1,
      },
    },
    false,
  );
  expect(screen.getAllByRole('textbox')).toHaveLength(1);
  expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
  fireEvent.change(screen.getByRole('textbox'), { target: { value: '感觉焦虑' } });
  fireEvent.click(screen.getByRole('button', { name: '保存' }));
  await waitFor(() => expect(submit).toHaveBeenCalledOnce());
  expect(close).not.toHaveBeenCalled();
  expect(screen.getByRole('textbox')).toHaveValue('感觉焦虑');
});

it('retries a failed autosave before committing the latest fields', async () => {
  const original = drafts.saveFutureDraft;
  vi.spyOn(drafts, 'saveFutureDraft')
    .mockRejectedValueOnce(new Error('temporary disk failure'))
    .mockImplementation(original);
  const { submit, close } = await mount({ kind: 'direction' });
  fireEvent.change(screen.getByLabelText('定向'), { target: { value: '可重试的方向' } });
  await screen.findByText('temporary disk failure');
  expect(screen.getByRole('status')).not.toHaveTextContent('已加密');
  expect(screen.getByLabelText('定向')).toHaveValue('可重试的方向');
  fireEvent.click(screen.getByRole('button', { name: '保存' }));
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
  expect(submit).toHaveBeenCalledOnce();
  expect(submit.mock.calls[0][0].get('text')).toBe('可重试的方向');
  expect((await drafts.loadFutureDrafts()).drafts).toEqual({});
});
it('retries draft cleanup without submitting the direction twice', async () => {
  const original = drafts.saveFutureDraft;
  let fail = true;
  vi.spyOn(drafts, 'saveFutureDraft').mockImplementation(async (key, value, revision) => {
    if (!value && fail) {
      fail = false;
      throw new Error('disk full');
    }
    return original(key, value, revision);
  });
  const { submit, close } = await mount({ kind: 'direction' });
  fireEvent.change(screen.getByLabelText('定向'), { target: { value: '只保存一次' } });
  fireEvent.click(screen.getByRole('button', { name: '保存' }));
  await screen.findByText(/草稿清理失败/);
  expect(screen.getByLabelText('定向')).toBeDisabled();
  expect(close).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: '保存' }));
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
  expect(submit).toHaveBeenCalledOnce();
});
it('does not overwrite a newer draft from another page', async () => {
  const { submit } = await mount({ kind: 'direction' });
  await drafts.saveFutureDraft('v2:direction:new', { fields: { text: '另一页' }, updatedAt: 2 }, 0);
  fireEvent.change(screen.getByLabelText('定向'), { target: { value: '过期表单' } });
  fireEvent.click(screen.getByRole('button', { name: '保存' }));
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('其他页面'));
  expect(submit).not.toHaveBeenCalled();
  expect((await drafts.loadFutureDrafts()).drafts['v2:direction:new'].fields.text).toBe('另一页');
});

it('keeps the latest edit pending when an earlier encrypted write finishes', async () => {
  let release!: () => void;
  let fail!: (error: Error) => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  const latest = new Promise<never>((_, reject) => {
    fail = reject;
  });
  const save = vi
    .spyOn(drafts, 'saveFutureDraft')
    .mockImplementationOnce(async () => {
      await pending;
      return { revision: 1, drafts: {}, encrypted: true };
    })
    .mockImplementationOnce(() => latest);
  await mount({ kind: 'direction' });
  const title = screen.getByLabelText('定向');
  fireEvent.change(title, { target: { value: '慢' } });
  await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
  fireEvent.change(title, { target: { value: '慢跑' } });
  await act(async () => {
    release();
  });
  await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
  fail(new Error('disk full'));
  await screen.findByText('disk full');
  expect(title).toHaveValue('慢跑');
  expect(screen.getByRole('status')).not.toHaveTextContent('已加密');
});

it('keeps an edited note in place on reflection failure and retries with the committed version', async () => {
  const note = { id: 'n', kind: 'advance' as const, createdAt: 1, content: '走了十分钟' };
  const item = {
    id: 'p',
    title: '散步',
    directionIds: [],
    notes: [note],
    aiVisibility: 'private' as const,
    createdAt: 1,
    updatedAt: 1,
  };
  const reflect = vi.fn();
  const close = vi.fn();
  const saved = { ...note, content: '走了三十分钟' };
  const submit = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(saved);
  render(
    <FutureEditor
      editor={{ kind: 'note', item, event: note }}
      language="zh"
      busy={false}
      notice=""
      submit={submit}
      close={close}
      onReflectNote={reflect}
    />,
  );
  const text = screen.getByRole('textbox');
  await waitFor(() => expect(text).toBeEnabled());
  expect(screen.queryByRole('button', { name: /沉淀至过去/ })).toBeNull();
  fireEvent.change(text, { target: { value: '  走了十分钟  ' } });
  expect(screen.queryByRole('button', { name: /沉淀至过去/ })).toBeNull();
  fireEvent.change(text, { target: { value: '  走了三十分钟  ' } });
  const save = screen.getByRole('button', { name: '保存并沉淀至过去' });
  fireEvent.click(save);
  await waitFor(() => expect(save).toBeEnabled());
  expect(submit).toHaveBeenCalledOnce();
  expect(close).not.toHaveBeenCalled();
  expect(reflect).not.toHaveBeenCalled();
  expect(text).toHaveValue('  走了三十分钟  ');
  fireEvent.click(save);
  await waitFor(() => expect(reflect).toHaveBeenCalledWith(item, saved));
  expect(close).toHaveBeenCalledOnce();
});

it('keeps a local draft on close, but discards it only on explicit confirmation', async () => {
  const { close } = await mount({ kind: 'direction' });
  fireEvent.change(screen.getByLabelText('定向'), { target: { value: '未提交的内容' } });
  fireEvent.click(screen.getByRole('button', { name: '关闭' }));
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
  cleanup();
  const reopened = await mount({ kind: 'direction' });
  expect(screen.getByLabelText('定向')).toHaveValue('未提交的内容');
  fireEvent.click(screen.getByRole('button', { name: '放弃修改' }));
  fireEvent.click(screen.getByRole('button', { name: '确认放弃' }));
  await waitFor(() => expect(reopened.close).toHaveBeenCalledOnce());
  expect((await drafts.loadFutureDrafts()).drafts).toEqual({});
  expect(reopened.submit).not.toHaveBeenCalled();
});
