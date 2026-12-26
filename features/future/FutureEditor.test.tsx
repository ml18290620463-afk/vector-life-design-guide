import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { accountSessionStorage } from '../../services/accountScope';
import * as drafts from '../../services/futureDraftRepository';
import { clear } from 'idb-keyval';
import { FutureEditor, type Editor } from './FutureEditor';
beforeEach(async () => {
  await clear();
  localStorage.clear();
  sessionStorage.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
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
  await waitFor(() => expect(screen.getAllByRole('textbox')[0]).toBeEnabled());
  return { submit, close };
};
it.each(['direction', 'progress'] as const)(
  'requires nonblank %s text before saving',
  async (kind) => {
    const { submit } = await mount({ kind });
    const title = screen.getAllByRole('textbox')[0];
    const save = screen.getByRole('button', { name: '保存' });
    expect(save).toBeDisabled();
    fireEvent.change(title, { target: { value: '　 ' } });
    expect(save).toBeDisabled();
    fireEvent.change(title, { target: { value: '清晨散步' } });
    expect(save).toBeEnabled();
    fireEvent.change(title, { target: { value: '' } });
    expect(save).toBeDisabled();
    fireEvent.submit(title.closest('form')!);
    expect(submit).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByText('放弃修改')).toBeEnabled());
  },
);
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
it('shows one brief unencrypted notice across editors, without restarting it on each keystroke', async () => {
  const save = vi
    .spyOn(drafts, 'saveFutureDraft')
    .mockImplementation(async (_key, _value, revision) => ({
      revision: revision + 1,
      drafts: {},
      encrypted: false,
    }));
  await mount({ kind: 'direction' });
  vi.useFakeTimers();
  const title = screen.getByLabelText('定向');
  const edit = async (input: HTMLElement, value: string) => {
    await act(async () => {
      fireEvent.change(input, { target: { value } });
    });
  };
  await edit(title, '散');
  const notice = screen.getByRole('status');
  expect(notice).toHaveTextContent('本机草稿未加密');
  act(() => vi.advanceTimersByTime(2000));
  await edit(title, '散步');
  expect(screen.getByRole('status')).toBe(notice);
  act(() => vi.advanceTimersByTime(1000));
  expect(screen.queryByRole('status')).toBeNull();
  await edit(title, '散步一小时');
  expect(screen.queryByRole('status')).toBeNull();
  expect(screen.getByRole('button', { name: '放弃修改' })).toBeEnabled();
  vi.useRealTimers();
  cleanup();
  await mount({ kind: 'progress' });
  await edit(screen.getByLabelText('推进名称'), '清晨散步');
  expect(save).toHaveBeenCalledTimes(4);
  expect(screen.queryByRole('status')).toBeNull();
});

it('still saves and only checks the notice once when session storage is blocked', async () => {
  const read = vi.spyOn(accountSessionStorage, 'getItem').mockImplementation(() => {
    throw new DOMException('Storage access blocked', 'SecurityError');
  });
  const { close } = await mount({ kind: 'direction' });
  const title = screen.getByLabelText('定向');
  fireEvent.change(title, { target: { value: '散' } });
  await screen.findByText('本机草稿未加密');
  fireEvent.change(title, { target: { value: '散步' } });
  fireEvent.click(screen.getByRole('button', { name: '关闭' }));
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
  expect(read).toHaveBeenCalledOnce();
  expect((await drafts.loadFutureDrafts()).drafts['v2:direction:new'].fields.text).toBe('散步');
});

it('keeps encrypted autosaves silent and leaves errors visible beyond the notice timer', async () => {
  vi.spyOn(drafts, 'saveFutureDraft')
    .mockResolvedValueOnce({ revision: 1, drafts: {}, encrypted: true })
    .mockResolvedValueOnce({ revision: 2, drafts: {}, encrypted: false })
    .mockRejectedValueOnce(new Error('草稿写入失败'));
  await mount({ kind: 'direction' });
  vi.useFakeTimers();
  const edit = async (value: string) => {
    await act(async () => {
      fireEvent.change(screen.getByLabelText('定向'), { target: { value } });
    });
  };
  await edit('读');
  expect(screen.queryByRole('status')).toBeNull();
  await edit('读书');
  expect(screen.getByRole('status')).toHaveTextContent('本机草稿未加密');
  await edit('每天读书');
  act(() => vi.advanceTimersByTime(10000));
  expect(screen.getByRole('status')).toHaveTextContent('草稿写入失败');
  expect(screen.getByLabelText('定向')).toHaveValue('每天读书');
});

it('combines restoration and the first privacy reminder without repeating it on later edits', async () => {
  await drafts.saveFutureDraft('v2:direction:new', { fields: { text: '散步' }, updatedAt: 1 }, 0);
  await mount({ kind: 'direction' });
  expect(screen.getByRole('status')).toHaveTextContent('已恢复草稿，未加密');
  cleanup();
  await mount({ kind: 'direction' });
  expect(screen.getByRole('status')).toHaveTextContent(/^已恢复草稿$/);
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
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('其他页面'));
  fireEvent.click(screen.getByRole('button', { name: '放弃修改' }));
  fireEvent.click(screen.getByRole('button', { name: '确认放弃' }));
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

it('keeps an edited note in place on save failure and retries with the committed version', async () => {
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
    />,
  );
  const text = screen.getByRole('textbox');
  await waitFor(() => expect(text).toBeEnabled());
  expect(screen.queryByRole('button', { name: /沉淀至过去/ })).toBeNull();
  fireEvent.change(text, { target: { value: '  走了十分钟  ' } });
  expect(screen.queryByRole('button', { name: /沉淀至过去/ })).toBeNull();
  fireEvent.change(text, { target: { value: '  走了三十分钟  ' } });
  expect(screen.queryByRole('button', { name: /提炼原则|沉淀至过去/ })).toBeNull();
  const save = screen.getByRole('button', { name: '保存' });
  fireEvent.click(save);
  await waitFor(() => expect(save).toBeEnabled());
  expect(submit).toHaveBeenCalledOnce();
  expect(close).not.toHaveBeenCalled();

  expect(text).toHaveValue('  走了三十分钟  ');
  fireEvent.click(save);
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
  expect(submit).toHaveBeenCalledTimes(2);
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
