import { clear } from 'idb-keyval';
import { useAppStore } from '../../stores/appStore';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { DiaryEntry } from '../../types';
import { usePastRecordProcessing } from './usePastRecordProcessing';
import { saveAvatarModel } from '../avatar/api/avatarModel';
const mocks = vi.hoisted(() => ({
  preview: vi.fn(),
  write: vi.fn(),
  model: vi.fn(),
}));
vi.mock('../avatar/api/avatar', () => ({ previewAvatarGrowth: mocks.preview }));
vi.mock('../avatar/api/avatarModel', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../avatar/api/avatarModel')>()),
  readAvatarModel: mocks.model,
}));
vi.mock('../../services/avatarExperienceCandidates', () => ({
  stageExperienceCandidates: mocks.write,
}));
const entry: DiaryEntry = {
  id: 'saved',
  title: '会议',
  content: '会议先确认目标',
  createdAt: 1,
  aiVisibility: 'allowed' as const,
  isLocked: false,
  tags: [],
};
beforeEach(async () => {
  await clear();
  useAppStore.setState({ masterPassword: null, isUnlocked: true });
  localStorage.clear();
  mocks.preview.mockReset().mockResolvedValue({
    atomicMemoryCandidates: [
      {
        id: 'candidate',
        status: 'candidate',
        facets: [],
        sourceRefs: [{ source: 'entry', id: 'saved' }],
      },
    ],
  });
  mocks.write.mockReset().mockResolvedValue(undefined);
  mocks.model.mockReset().mockReturnValue({ provider: 'openrouter', model: 'test' });
});
it('keeps records usable without a model and extracts after one is configured', async () => {
  mocks.model.mockReturnValue(null);
  const resolveRelations = vi.fn();
  const first = renderHook(() => usePastRecordProcessing([entry], resolveRelations));
  await new Promise((resolve) => setTimeout(resolve, 250));
  expect(first.result.current.error).toBe('');
  expect(mocks.preview).not.toHaveBeenCalled();
  expect(mocks.write).not.toHaveBeenCalled();
  expect(localStorage.getItem('vector:past:processing:v1')).toBeNull();
  first.unmount();

  mocks.model.mockReturnValue({ provider: 'openrouter', model: 'test' });
  renderHook(() => usePastRecordProcessing([entry], resolveRelations));
  await waitFor(() => expect(mocks.preview).toHaveBeenCalledOnce());
  await waitFor(() => expect(mocks.write).toHaveBeenCalledOnce());
  expect(localStorage.getItem('vector:past:processing:v1')).toContain('fingerprint');
});
it('resumes skipped records when model settings are saved without reopening Past', async () => {
  mocks.model.mockReturnValue(null);
  const entries = [{ ...entry, relatedEntryIds: ['stale'] }];
  const resolveRelations = vi.fn();
  renderHook(() => usePastRecordProcessing(entries, resolveRelations));
  await waitFor(() => expect(resolveRelations).toHaveBeenCalled());
  expect(mocks.preview).not.toHaveBeenCalled();
  expect(localStorage.getItem('vector:past:processing:v1')).toBeNull();

  const config = { baseUrl: 'https://example.com/v1', apiKey: 'test-key', model: 'test' };
  mocks.model.mockReturnValue(config);
  act(() => saveAvatarModel(config));
  await waitFor(() => expect(mocks.write).toHaveBeenCalledOnce());
  expect(localStorage.getItem('vector:past:processing:v1')).toContain('fingerprint');

  act(() => saveAvatarModel({ ...config, model: 'another-model' }));
  await act(() => new Promise((resolve) => setTimeout(resolve, 250)));
  expect(mocks.preview).toHaveBeenCalledOnce();
});

it('processes saved records in Past with source references, excluding locked and sample records', async () => {
  const entries = [
    entry,
    { ...entry, id: 'locked', isLocked: true },
    { ...entry, id: 'sample', isSample: true },
  ];
  renderHook(() => usePastRecordProcessing(entries));
  await waitFor(() => expect(mocks.write).toHaveBeenCalledOnce());
  expect(mocks.preview).toHaveBeenCalledOnce();
  expect(mocks.preview.mock.calls[0][0]).toMatchObject({ source: 'past', sourceEntryId: 'saved' });
  expect(mocks.preview.mock.calls[0][0].messages).toEqual([
    { role: 'user', content: '会议先确认目标', createdAt: 1 },
  ]);
  expect(mocks.preview.mock.calls[0][0].evidenceSources).toEqual([
    { entryId: 'saved', content: '会议先确认目标', createdAt: 1 },
  ]);
  expect(mocks.write).toHaveBeenCalledWith(
    [
      {
        id: 'candidate',
        status: 'candidate',
        facets: [],
        sourceRefs: [{ source: 'entry', id: 'saved' }],
      },
    ],
    0,
    expect.any(Function),
  );
});
it('submits only candidate status to the memory merge on re-entry', async () => {
  renderHook(() => usePastRecordProcessing([entry]));
  await waitFor(() => expect(mocks.write).toHaveBeenCalledOnce());
  expect(mocks.write.mock.calls[0][0]).toEqual([
    expect.objectContaining({ id: 'candidate', status: 'candidate' }),
  ]);
});
it('cancels writes if the page closes while extraction is pending', async () => {
  let complete: (value: object) => void = () => {};
  mocks.preview.mockImplementation(
    () =>
      new Promise((resolve) => {
        complete = resolve;
      }),
  );
  const { unmount } = renderHook(() => usePastRecordProcessing([entry]));
  unmount();
  complete({ atomicMemoryCandidates: [{ id: 'candidate' }] });
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(mocks.write).not.toHaveBeenCalled();
});
it('supports retry after failed candidate storage', async () => {
  mocks.write.mockRejectedValueOnce(new Error('storage failed')).mockResolvedValue(undefined);
  const entries = [entry];
  const { result } = renderHook(() => usePastRecordProcessing(entries));
  await waitFor(() => expect(result.current.error).toBeTruthy());
  act(() => result.current.retry());
  await waitFor(() => expect(mocks.write).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(result.current.error).toBe(''));
});
it('does not extract again when saving relations only changes updatedAt', async () => {
  const { rerender } = renderHook(({ entries }) => usePastRecordProcessing(entries), {
    initialProps: { entries: [entry] },
  });
  await waitFor(() => expect(mocks.write).toHaveBeenCalledOnce());
  rerender({ entries: [{ ...entry, updatedAt: 10, relatedEntryIds: ['other'] }] });
  await new Promise((resolve) => setTimeout(resolve, 10));
  expect(mocks.preview).toHaveBeenCalledOnce();
});

it('persists extraction completion across re-entry but reprocesses edited content', async () => {
  const first = renderHook(() => usePastRecordProcessing([entry]));
  await waitFor(() => expect(mocks.preview).toHaveBeenCalledOnce());
  await waitFor(() =>
    expect(localStorage.getItem('vector:past:processing:v1')).toContain('fingerprint'),
  );
  first.unmount();
  const second = renderHook(() => usePastRecordProcessing([entry]));
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(mocks.preview).toHaveBeenCalledOnce();
  second.unmount();
  renderHook(() => usePastRecordProcessing([{ ...entry, content: '新内容' }]));
  await waitFor(() => expect(mocks.preview).toHaveBeenCalledTimes(2));
});

it('refreshes relations when the archive grows without extracting unchanged records again', async () => {
  const resolve = vi.fn();
  const { rerender } = renderHook(({ entries }) => usePastRecordProcessing(entries, resolve), {
    initialProps: { entries: [entry] },
  });
  await waitFor(() => expect(mocks.write).toHaveBeenCalledOnce());
  const other = { ...entry, id: 'other', content: entry.content };
  rerender({ entries: [entry, other] });
  await waitFor(() => expect(resolve).toHaveBeenCalledWith(entry.id, ['other']));
  await waitFor(() => expect(mocks.preview).toHaveBeenCalledTimes(2));
});

it('extracts supplements separately at their recording time without reprocessing the original', async () => {
  const { rerender } = renderHook(({ entries }) => usePastRecordProcessing(entries), {
    initialProps: { entries: [entry] },
  });
  await waitFor(() => expect(mocks.write).toHaveBeenCalledOnce());
  rerender({
    entries: [
      { ...entry, supplements: [{ id: 'later', content: '后来补充的理解', createdAt: 200 }] },
    ],
  });
  await waitFor(() => expect(mocks.preview).toHaveBeenCalledTimes(2));
  expect(mocks.preview.mock.calls[1][0]).toMatchObject({
    messages: [{ role: 'user', content: '后来补充的理解', createdAt: 200 }],
    sourceEntryId: entry.id,
    sourceSupplementId: 'later',
    occurredAt: 200,
  });
  expect(mocks.preview.mock.calls[1][0].evidenceSources[0]).toMatchObject({
    entryId: entry.id,
    supplementId: 'later',
    content: '后来补充的理解',
  });
});

it('uses related evidence instead of simply the most recent records', async () => {
  const related = { ...entry, id: 'related', createdAt: 2 };
  const unrelated = {
    ...entry,
    id: 'unrelated',
    content: '烤箱预热，蛋糕烘焙完成',
    createdAt: 100,
  };
  const entries = [entry, unrelated, related];
  renderHook(() => usePastRecordProcessing(entries));
  await waitFor(() => expect(mocks.preview).toHaveBeenCalled());
  expect(
    mocks.preview.mock.calls[0][0].evidenceSources.map(
      (source: { entryId: string }) => source.entryId,
    ),
  ).toEqual(['saved', 'related']);
});
