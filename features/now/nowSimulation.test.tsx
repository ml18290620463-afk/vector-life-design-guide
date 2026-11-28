import '@testing-library/jest-dom/vitest';
import React, { useState } from 'react';
import { clear } from 'idb-keyval';
import { loadNowDraft } from '../../services/nowDraftRepository';
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { useNowDraft } from './hooks/useNowDraft';
import { useMaterialPicker } from './hooks/useMaterialPicker';
import { NowFlow } from './NowFlow';
import { TagSelectPage } from './components/TagSelectPage';
import { createEmptyDraft } from './state/nowRules';
import { postRecord } from './api/records';
import { STORAGE_KEYS } from './constants/config';
import type { Material, NowRoute } from './types/now';

// jsdom does not implement the native dialog lifecycle.
beforeEach(() => {
  const media = window.matchMedia('(max-width: 767px)');
  vi.spyOn(window, 'matchMedia').mockReturnValue({ ...media, matches: true });
  vi.spyOn(HTMLDialogElement.prototype, 'showModal').mockImplementation(function () {
    this.setAttribute('open', '');
  });
  vi.spyOn(HTMLDialogElement.prototype, 'close').mockImplementation(function () {
    this.removeAttribute('open');
  });
});

vi.mock('./api/records', () => ({ postRecord: vi.fn().mockResolvedValue({}) }));
vi.mock('../../services/neuralSemanticRecall', () => ({
  findNeuralRelatedEntryIds: vi.fn().mockResolvedValue([]),
}));
vi.mock('../../services/avatarIntelligence', () => ({
  buildAvatarGrowthPreview: vi.fn().mockResolvedValue({ atomicMemoryCandidates: [] }),
}));

beforeEach(async () => {
  await clear();
  vi.stubGlobal('prompt', vi.fn());
  vi.clearAllMocks();
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.mocked(postRecord).mockResolvedValue({ id: 'remote', sync_status: 'synced' });
});

type Persist = React.ComponentProps<typeof NowFlow>['onPersistRecord'];
function Flow({ persist, exit = vi.fn() }: { persist: Persist; exit?: () => void }) {
  const [route, setRoute] = useState<NowRoute>('now');
  return (
    <NowFlow
      route={route}
      mobileShell
      theme="dark"
      language="zh"
      onRouteChange={setRoute}
      onExit={exit}
      onPersistRecord={persist}
    />
  );
}
const input = () => screen.getByLabelText('此刻发生了什么？');
async function fillRecord() {
  fireEvent.change(input(), { target: { value: '今天主动澄清会议目标，讨论更聚焦。' } });
  fireEvent.click(screen.getByLabelText('心情与事件'));
  fireEvent.click(await screen.findByRole('button', { name: '工作事业' }));
  fireEvent.click(screen.getByRole('button', { name: '返回' }));
}
const saved: Persist = async (payload) => ({
  ...payload,
  id: payload.id ?? 'test-record',
  createdAt: Date.now(),
  isLocked: false,
});

describe('Now simulated input integration', () => {
  it('cancels consent without saving and explicitly authorizes a later save', async () => {
    const persist = vi.fn(saved);
    render(<Flow persist={persist} />);
    await waitFor(() => expect(input()).toBeEnabled());
    await fillRecord();
    fireEvent.click(screen.getByLabelText('保存到过去'));
    fireEvent.click(await screen.findByRole('button', { name: '返回编辑' }));
    expect(persist).not.toHaveBeenCalled();
    expect(input()).toHaveValue('今天主动澄清会议目标，讨论更聚焦。');
    await waitFor(() => expect(screen.getByLabelText('保存到过去')).toBeEnabled());
    fireEvent.click(screen.getByLabelText('保存到过去'));
    fireEvent.click(await screen.findByRole('button', { name: /允许 AI 可见/ }));
    await waitFor(() => expect(persist).toHaveBeenCalledOnce());
    expect(persist.mock.calls[0][0]).toMatchObject({ aiVisibility: 'allowed' });
  });

  it('saves entered text and event without mood, preserves timestamp, clears editor', async () => {
    const persist = vi.fn(saved);
    render(<Flow persist={persist} />);
    await screen.findByLabelText('此刻发生了什么？');
    await waitFor(() => expect(screen.getByLabelText('此刻发生了什么？')).toBeEnabled());
    const timestamp = document.querySelector('time')!.textContent;
    await fillRecord();
    fireEvent.click(screen.getByLabelText('保存到过去'));
    fireEvent.click(await screen.findByRole('button', { name: /仅自己可见/ }));
    await waitFor(() => expect(input()).toHaveValue(''));
    expect(persist).toHaveBeenCalledTimes(1);
    expect(persist.mock.calls[0][0]).toMatchObject({
      content: '今天主动澄清会议目标，讨论更聚焦。',
      tags: ['事件:工作事业'],
      title: timestamp,
      aiVisibility: 'private',
    });
  });
  it('retains failed draft and reuses id on retry', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const persist = vi
      .fn()
      .mockRejectedValueOnce(new Error('模拟存储失败'))
      .mockImplementation(saved);
    render(<Flow persist={persist} />);
    await screen.findByLabelText('此刻发生了什么？');
    await waitFor(() => expect(screen.getByLabelText('此刻发生了什么？')).toBeEnabled());
    await fillRecord();
    fireEvent.click(screen.getByLabelText('保存到过去'));
    fireEvent.click(await screen.findByRole('button', { name: /仅自己可见/ }));
    await screen.findByText('模拟存储失败');
    expect(input()).toHaveValue('今天主动澄清会议目标，讨论更聚焦。');
    fireEvent.click(screen.getByLabelText('保存到过去'));
    fireEvent.click(await screen.findByRole('button', { name: /仅自己可见/ }));
    await waitFor(() => expect(input()).toHaveValue(''));
    expect(persist.mock.calls[0][0].id).toBe(persist.mock.calls[1][0].id);
  });
  it('keeps image material after a failed save and writes one record when retried', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const persisted = new Map<string, Parameters<NonNullable<Persist>>[0]>();
    let attempts = 0;
    const persist = vi.fn(async (payload: Parameters<NonNullable<Persist>>[0]) => {
      attempts += 1;
      if (attempts === 1) throw new Error('模拟存储失败');
      persisted.set(payload.id!, payload);
      return { ...payload, id: payload.id!, createdAt: Date.now(), isLocked: false };
    });
    render(<Flow persist={persist} />);
    await screen.findByLabelText('此刻发生了什么？');
    await waitFor(() => expect(screen.getByLabelText('此刻发生了什么？')).toBeEnabled());
    await fillRecord();
    const picker = document.querySelector('input[type=file][accept="image/*"]') as HTMLInputElement;
    fireEvent.change(picker, {
      target: { files: [new File(['tiny image'], 'recovery.png', { type: 'image/png' })] },
    });
    await waitFor(() => expect(document.querySelector('.now-material')).not.toBeNull());

    fireEvent.click(screen.getByLabelText('保存到过去'));
    fireEvent.click(await screen.findByRole('button', { name: /仅自己可见/ }));
    await screen.findByText('模拟存储失败');
    expect(input()).toHaveValue('今天主动澄清会议目标，讨论更聚焦。');
    expect(document.querySelector('.now-material')).not.toBeNull();
    await waitFor(async () => {
      const draft = (await loadNowDraft()).draft;
      expect(draft?.text).toBe('今天主动澄清会议目标，讨论更聚焦。');
      expect(draft?.materials).toHaveLength(1);
      expect(draft?.materials[0]).toMatchObject({ type: 'image', local_path: 'recovery.png' });
    });

    fireEvent.click(screen.getByLabelText('保存到过去'));
    fireEvent.click(await screen.findByRole('button', { name: /仅自己可见/ }));
    await waitFor(() => expect(input()).toHaveValue(''));
    expect(persist).toHaveBeenCalledTimes(2);
    expect(persist.mock.calls[0][0].id).toBe(persist.mock.calls[1][0].id);
    expect(persisted.size).toBe(1);
    expect([...persisted.values()][0].nowMaterials).toHaveLength(1);
  });
  it('blocks repeated save while persistence is pending', async () => {
    let resolve!: (v: Awaited<ReturnType<Persist>>) => void;
    const persist = vi.fn<Persist>(
      () =>
        new Promise((r) => {
          resolve = r;
        }),
    );
    render(<Flow persist={persist} />);
    await screen.findByLabelText('此刻发生了什么？');
    await waitFor(() => expect(screen.getByLabelText('此刻发生了什么？')).toBeEnabled());
    await fillRecord();
    const send = screen.getByLabelText('保存到过去');
    fireEvent.click(send);
    fireEvent.click(send);
    expect(send).toBeDisabled();
    expect(persist).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole('button', { name: /仅自己可见/ }));
    await waitFor(() => expect(persist).toHaveBeenCalledTimes(1));
    await act(async () => resolve(await saved(persist.mock.calls[0][0])));
  });
  it('commits locally without creating a plaintext remote queue', async () => {
    const persist = vi.fn(saved);
    render(<Flow persist={persist} />);
    await screen.findByLabelText('此刻发生了什么？');
    await waitFor(() => expect(screen.getByLabelText('此刻发生了什么？')).toBeEnabled());
    await fillRecord();
    fireEvent.click(screen.getByLabelText('保存到过去'));
    fireEvent.click(await screen.findByRole('button', { name: /仅自己可见/ }));
    await waitFor(() => expect(input()).toHaveValue(''));
    expect(persist).toHaveBeenCalledOnce();
    expect(postRecord).not.toHaveBeenCalled();
    expect(localStorage.getItem(STORAGE_KEYS.pendingRecords)).toBeNull();
  });
  it('saves the draft before returning and restores it on re-entry', async () => {
    const exit = vi.fn();
    const view = render(<Flow persist={vi.fn(saved)} exit={exit} />);
    await screen.findByLabelText('此刻发生了什么？');
    await waitFor(() => expect(screen.getByLabelText('此刻发生了什么？')).toBeEnabled());
    await fillRecord();
    fireEvent.click(screen.getByLabelText('返回过去'));
    await waitFor(() => expect(exit).toHaveBeenCalledOnce());
    expect(screen.queryByRole('dialog')).toBeNull();
    view.unmount();
    const hook = renderHook(() => useNowDraft());
    await waitFor(() => expect(hook.result.current.ready).toBe(true));
    expect(hook.result.current.draft.text).toBe('今天主动澄清会议目标，讨论更聚焦。');
  });
  it.each(['继续编辑', '确认清空'])(
    'explicit clear choice %s preserves or clears the draft',
    async (choice) => {
      const exit = vi.fn();
      const view = render(<Flow persist={vi.fn(saved)} exit={exit} />);
      await screen.findByLabelText('此刻发生了什么？');
      await waitFor(() => expect(screen.getByLabelText('此刻发生了什么？')).toBeEnabled());
      await fillRecord();
      fireEvent.click(screen.getByRole('button', { name: '清空草稿' }));
      fireEvent.click(screen.getByRole('button', { name: choice }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      const expected = choice === '继续编辑' ? '今天主动澄清会议目标，讨论更聚焦。' : '';
      expect(input()).toHaveValue(expected);
      expect(exit).not.toHaveBeenCalled();
      view.unmount();
      await waitFor(async () => expect((await loadNowDraft()).draft?.text ?? '').toBe(expected));
      const hook = renderHook(() => useNowDraft());
      await waitFor(() => expect(hook.result.current.ready).toBe(true));
      expect(hook.result.current.draft.text).toBe(expected);
    },
  );
  it('preserves tag changes immediately on return', async () => {
    render(<Flow persist={vi.fn(saved)} />);
    await screen.findByLabelText('此刻发生了什么？');
    await waitFor(() => expect(screen.getByLabelText('此刻发生了什么？')).toBeEnabled());
    fireEvent.click(screen.getByLabelText('心情与事件'));
    fireEvent.click(screen.getByText('平静'));
    fireEvent.click(screen.getByLabelText('返回'));
    expect(screen.getByLabelText('心情与事件')).toHaveTextContent('平静');
  });
  it.each([' ', '短', '这是超过十二个字符的自定义标签内容'])(
    'rejects invalid custom tag %s',
    (value) => {
      vi.spyOn(window, 'prompt').mockReturnValue(value);
      render(
        <TagSelectPage
          draft={createEmptyDraft()}
          setDraft={vi.fn()}
          onBack={vi.fn()}
          showToast={vi.fn()}
        />,
      );
      fireEvent.click(screen.getByLabelText('为事件添加自定义锚点'));
      expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.customAnchors) || '[]')).toEqual([]);
    },
  );
  it('trims and deduplicates custom tags', () => {
    vi.spyOn(window, 'prompt').mockReturnValue('  深度学习  ');
    render(
      <TagSelectPage
        draft={createEmptyDraft()}
        setDraft={vi.fn()}
        onBack={vi.fn()}
        showToast={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByLabelText('为事件添加自定义锚点'));
    fireEvent.click(screen.getByLabelText('为事件添加自定义锚点'));
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.customAnchors) || '[]')).toEqual([
      '深度学习',
    ]);
  });
  it('rejects whitespace content and exits an empty editor without a prompt', async () => {
    const persist = vi.fn(saved),
      exit = vi.fn();
    render(<Flow persist={persist} exit={exit} />);
    await screen.findByLabelText('此刻发生了什么？');
    await waitFor(() => expect(screen.getByLabelText('此刻发生了什么？')).toBeEnabled());
    fireEvent.click(screen.getByLabelText('返回过去'));
    expect(exit).toHaveBeenCalledOnce();
    expect(window.prompt).not.toHaveBeenCalled();
    fireEvent.change(input(), { target: { value: '   ' } });
    fireEvent.click(screen.getByLabelText('保存到过去'));
    expect(persist).not.toHaveBeenCalled();
    expect(input()).toHaveAttribute('maxlength', '5000');
  });
  it('enforces max three tags and supports deselection', () => {
    const toast = vi.fn();
    const setDraft = vi.fn();
    render(
      <TagSelectPage
        draft={createEmptyDraft()}
        setDraft={setDraft}
        onBack={vi.fn()}
        showToast={toast}
      />,
    );
    for (const label of ['工作事业', '财务收支', '身心健康', '人际交往'])
      fireEvent.click(screen.getByText(label));
    expect(toast).toHaveBeenCalledWith('最多选择 3 个');
    fireEvent.click(screen.getByText('工作事业'));
    fireEvent.click(screen.getByLabelText('返回'));
    expect(setDraft.mock.calls.at(-1)![0](createEmptyDraft()).event_tags).toEqual([
      '财务收支',
      '身心健康',
    ]);
  });
  it('warns before leaving unsaved input and stops warning after saving', async () => {
    const h = renderHook(() => useNowDraft());
    await waitFor(() => expect(h.result.current.ready).toBe(true));
    const empty = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(empty);
    expect(empty.defaultPrevented).toBe(false);
    act(() => h.result.current.setDraft((d) => ({ ...d, text: '尚未保存的经历' })));
    const dirty = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(dirty);
    expect(dirty.defaultPrevented).toBe(true);
    await act(async () => {
      await h.result.current.saveDraft();
    });
    const saved = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(saved);
    expect(saved.defaultPrevented).toBe(false);
  });
  it('flushes typing on unmount and restores it on remount', async () => {
    const h = renderHook(() => useNowDraft());
    await waitFor(() => expect(h.result.current.ready).toBe(true));
    act(() => h.result.current.setDraft((d) => ({ ...d, text: '尚未保存的经历' })));
    h.unmount();
    await waitFor(async () => expect((await loadNowDraft()).draft?.text).toBe('尚未保存的经历'));
    const fresh = renderHook(() => useNowDraft());
    await waitFor(() => expect(fresh.result.current.ready).toBe(true));
    expect(fresh.result.current.draft.text).toBe('尚未保存的经历');
  });
});

describe('Now material input', () => {
  const setup = (materials: Material[] = []) => {
    const onAdd = vi.fn(),
      onError = vi.fn();
    const hook = renderHook(() => useMaterialPicker({ materials, onAdd, onError }));
    return { ...hook, onAdd, onError };
  };
  it('adds a valid link and ignores empty input', () => {
    const h = setup();
    act(() => h.result.current.addLink('https://example.com'));
    act(() => h.result.current.addLink(''));
    expect(h.onAdd).toHaveBeenCalledTimes(1);
    expect(h.onAdd.mock.calls[0][0][0].url).toBe('https://example.com/');
  });
  it('accepts a pasted domain without requiring a protocol', () => {
    const h = setup();
    act(() => h.result.current.addLink('  example.com/article  '));
    expect(h.onAdd.mock.calls[0][0][0].url).toBe('https://example.com/article');
  });
  it.each(['   ', 'not a url', 'javascript:alert(1)'])('reject invalid link %s', (value) => {
    const h = setup();
    act(() => h.result.current.addLink(value));
    expect(h.onAdd).not.toHaveBeenCalled();
  });
  it.each(['image', 'video'] as const)(
    'reads %s file and rejects oversized input',
    async (type) => {
      const h = setup();
      const file = new File(['test'], `sample.${type}`, {
        type: `${type}/${type === 'image' ? 'png' : 'mp4'}`,
      });
      await act(async () => h.result.current.addFiles([file] as unknown as FileList, type));
      expect(h.onAdd.mock.calls[0][0][0]).toMatchObject({ type, local_path: file.name });
      expect(h.onAdd.mock.calls[0][0][0].url).toMatch(/^data:/);
      Object.defineProperty(file, 'size', { value: 101 * 1024 * 1024 });
      await act(async () => h.result.current.addFiles([file] as unknown as FileList, type));
      expect(h.onError).toHaveBeenCalled();
      expect(h.onAdd).toHaveBeenCalledTimes(1);
    },
  );
  it('rejects an oversized batch without silently dropping the ninth image', async () => {
    const h = setup();
    const files = Array.from(
      { length: 9 },
      (_, i) => new File(['x'], `${i}.png`, { type: 'image/png' }),
    );
    await act(async () => h.result.current.addFiles(files as unknown as FileList, 'image'));
    expect(h.onAdd).not.toHaveBeenCalled();
    expect(h.onError).toHaveBeenCalled();
  });
  it('allows a link alongside an existing image', () => {
    const h = setup([{ id: 'i', type: 'image', url: '', sort_order: 0 }]);
    act(() => h.result.current.addLink('https://example.com'));
    expect(h.onError).not.toHaveBeenCalled();
    expect(h.onAdd.mock.calls[0][0][0]).toMatchObject({
      type: 'link',
      url: 'https://example.com/',
    });
  });
  it('rejects non-image contents selected for image import', async () => {
    const h = setup();
    await act(async () =>
      h.result.current.addFiles(
        [new File(['text'], 'bad.txt', { type: 'text/plain' })] as unknown as FileList,
        'image',
      ),
    );
    expect(h.onAdd).not.toHaveBeenCalled();
  });
});
