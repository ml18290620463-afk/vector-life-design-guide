import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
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
  expect(screen.getByLabelText('AI 可见范围')).toHaveValue('private');
  expect(screen.queryByText('希望完成的日期')).toBeNull();
  fireEvent.change(screen.getByLabelText('我想推进什么？'), { target: { value: '写一本书' } });
  fireEvent.click(screen.getByRole('button', { name: '保存' }));
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
  expect(submit.mock.calls[0][0].get('text')).toBe('写一本书');
});
it('uses one obstacle field and keeps the editor open when persistence fails', async () => {
  const { submit, close } = await mount(
    {
      kind: 'obstacle',
      direction: {
        id: 'd',
        title: '方向',
        status: 'active',
        currentStep: null,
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
  fireEvent.change(screen.getByLabelText('我想推进什么？'), { target: { value: '可重试的方向' } });
  await screen.findByText('temporary disk failure');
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
  fireEvent.change(screen.getByLabelText('我想推进什么？'), { target: { value: '只保存一次' } });
  fireEvent.click(screen.getByRole('button', { name: '保存' }));
  await waitFor(() => expect(screen.getByLabelText('我想推进什么？')).toBeDisabled());
  expect(close).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: '保存' }));
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
  expect(submit).toHaveBeenCalledOnce();
});
it('does not overwrite a newer draft from another page', async () => {
  const { submit } = await mount({ kind: 'direction' });
  await drafts.saveFutureDraft('v2:direction:new', { fields: { text: '另一页' }, updatedAt: 2 }, 0);
  fireEvent.change(screen.getByLabelText('我想推进什么？'), { target: { value: '过期表单' } });
  fireEvent.click(screen.getByRole('button', { name: '保存' }));
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('其他页面'));
  expect(submit).not.toHaveBeenCalled();
  expect((await drafts.loadFutureDrafts()).drafts['v2:direction:new'].fields.text).toBe('另一页');
});
