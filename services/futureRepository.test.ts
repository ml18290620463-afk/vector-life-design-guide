import { beforeEach, describe, expect, it } from 'vitest';
import { clear, get, set } from 'idb-keyval';
import { DiaryStorageKeys as K } from './diaryStorage';
import {
  saveDirection,
  adjustCurrentStep,
  completeCurrentStep,
  recordObstacle,
  setDirectionStatus,
  deleteDirection,
  deleteProgress,
  readFutureSnapshot,
  stateFrom,
  saveArchiveDirection,
  detachFutureSources,
} from './futureRepository';
import { exportVaultBackup, importVaultBackup } from './vaultBackup';
import { useAppStore } from '../stores/appStore';

beforeEach(async () => {
  await clear();
  localStorage.clear();
  useAppStore.setState({ masterPassword: null, isUnlocked: true });
});
const legacy = () => ({
  schemaVersion: 1,
  revision: 2,
  visions: [],
  goals: [
    {
      id: 'g',
      title: '旧方向',
      status: 'active',
      aiVisibility: 'private',
      measurement: { kind: 'narrative' },
      tags: [],
      revision: 1,
      createdAt: 1,
      updatedAt: 2,
    },
  ],
  items: [],
  events: [],
  revisions: [],
  closures: [],
  receipts: [],
});
describe('Future two-layer repository', () => {
  it('migrates old records losslessly, deterministically and only once', async () => {
    const old = {
      ...legacy(),
      receipts: [{ operationId: 'op', digest: 'digest', eventIds: [], revision: 1 }],
    };
    await set(K.future, old);
    const first = await readFutureSnapshot();
    expect(first.state.directions[0]).toMatchObject({
      id: 'g',
      title: '旧方向',
      aiVisibility: 'private',
    });
    expect(first.state.legacyArchives?.[0].state).toEqual(old);
    expect(first.state).toEqual(stateFrom(old));
    expect((await readFutureSnapshot()).state).toEqual(first.state);
    expect(await get(K.future)).toEqual(first.state);
  });
  it('migrates standalone legacy actions without dropping their provenance', () => {
    const state = stateFrom(undefined, [
      { id: 'a', title: '行动', status: 'pending', createdAt: 1, sourceEntryId: 'entry' },
    ]);
    expect(state.directions[0]).toMatchObject({
      id: 'a',
      currentStep: { text: '行动' },
      sourceEntryIds: ['entry'],
      aiVisibility: 'private',
    });
  });
  it('rejects broken migration atomically instead of replacing old data', async () => {
    const old = legacy();
    old.goals[0] = { ...old.goals[0], visionId: 'missing' } as (typeof old.goals)[0];
    await set(K.future, old);
    await expect(readFutureSnapshot()).rejects.toThrow();
    expect(await get(K.future)).toEqual(old);
  });
  it('does not expand access after clearing legacy action evidence or a retained event source', async () => {
    const d = await saveDirection({ title: '保留事件', aiVisibility: 'allowed' });
    const unrelated = await saveDirection({ title: '无关', aiVisibility: 'allowed' });
    const state = (await readFutureSnapshot()).state;
    state.events.push({
      id: 'e',
      directionId: d.id,
      createdAt: d.createdAt + 1,
      kind: 'advance',
      content: '保留正文',
      sourceEntryId: 'gone',
    });
    const values: Record<string, unknown> = {
      [K.future]: state,
      [K.actions]: [
        {
          id: 'older',
          title: '旧行动',
          createdAt: 1,
          status: 'pending',
          aiVisibility: 'allowed',
          evidenceEntryIds: ['gone', 'kept'],
        },
      ],
    };
    detachFutureSources(values, new Set(['gone']), true);
    const saved = stateFrom(values[K.future]);
    expect(saved.directions.find((v) => v.id === d.id)).toMatchObject({ aiVisibility: 'private' });
    expect(saved.directions.find((v) => v.id === unrelated.id)).toEqual(unrelated);
    expect(saved.events[0].content).toBe('保留正文');
    expect(saved.events[0].sourceEntryId).toBeUndefined();
    expect(values[K.actions]).toMatchObject([
      { id: 'older', aiVisibility: 'private', evidenceEntryIds: ['kept'] },
    ]);
  });
  it('persists steps, automatic events, silent blockers and all archive states', async () => {
    const d = await saveDirection({ title: '方向', aiVisibility: 'private' });
    await adjustCurrentStep(d.id, '第一步');
    await completeCurrentStep(d.id, '第二步');
    await recordObstacle(d.id, '今天很焦虑');
    for (const status of ['paused', 'completed', 'abandoned', 'active'] as const)
      await setDirectionStatus(d.id, status);
    const { state } = await readFutureSnapshot();
    expect(state.events.slice(0, 3)).toMatchObject([
      { kind: 'pivot' },
      { kind: 'advance', content: '第一步' },
      { kind: 'obstacle', blockerType: 'emotion' },
    ]);
    expect(state.events.slice(3).map((e) => e.nextStatus)).toEqual([
      'paused',
      'completed',
      'abandoned',
      'active',
    ]);
    expect(state.directions[0].currentStep?.text).toBe('第二步');
    await expect(saveDirection({ ...d, title: 'stale' }, -1)).rejects.toThrow('方向已更新');
    await deleteDirection(d.id);
    expect((await readFutureSnapshot()).state).toMatchObject({ directions: [], events: [] });
  });
  it('sends an Avatar action to independent progress once and removes its origin on deletion', async () => {
    const input = {
      proposalId: 'action1',
      kind: 'action' as const,
      text: '练琴',
      tags: [],
      sourceRefs: [],
    };
    const origin = await saveArchiveDirection(input);
    expect(await saveArchiveDirection(input)).toEqual(origin);
    const { state } = await readFutureSnapshot();
    expect(state.directions).toHaveLength(0);
    expect(state.progress).toMatchObject([
      { id: origin.id, title: '练琴', aiVisibility: 'private' },
    ]);
    await deleteProgress(state.progress![0]);
    expect((await readFutureSnapshot()).state.archiveOrigins).toEqual({});
  });
  it('makes confirmed Avatar saves idempotent and rejects changed replay', async () => {
    const input = {
      proposalId: 'proposal',
      kind: 'goal' as const,
      text: '方向',
      tags: [],
      sourceRefs: [],
    };
    const first = await saveArchiveDirection(input);
    expect(await saveArchiveDirection(input)).toEqual(first);
    await expect(saveArchiveDirection({ ...input, text: 'changed' })).rejects.toThrow();
    expect((await readFutureSnapshot()).state.directions).toHaveLength(1);
    await deleteDirection(first.id);
    expect((await readFutureSnapshot()).state.archiveOrigins).toEqual({});
  });
});

it('keeps backups restorable after deleting a migrated parent and never remigrates it', async () => {
  await set(K.future, legacy());
  await set(K.actions, [{ id: 'a', title: '旧行动', goalId: 'g', status: 'active', createdAt: 1 }]);
  await readFutureSnapshot();
  await deleteDirection('g');
  const backup = await exportVaultBackup('test');
  await importVaultBackup(backup, 'replace');
  expect((await readFutureSnapshot()).state.directions.map((d) => d.id)).toEqual(['a']);
  expect((await readFutureSnapshot()).state.legacyArchives?.[0].state.goals).toHaveLength(1);
});
