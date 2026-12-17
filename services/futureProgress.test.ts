import { beforeEach, expect, it } from 'vitest';
import { clear } from 'idb-keyval';
import { buildGuidanceSources } from './avatarGuidanceSources';
import { mergeFutureBackup } from './vaultBackupNormalization';
import { lastActivity, progressView } from './futureProgress';
import {
  createProgress,
  updateProgress,
  deleteProgress,
  saveDirection,
  setDirectionStatus,
  setDirectionProgress,
  deleteDirection,
  setProgressDirections,
  recordAdvance,
  adjustCurrentStep,
  completeCurrentStep,
  followUpCompletion,
  readFutureSnapshot,
  stateFrom,
  emptyFutureState,
} from './futureRepository';

beforeEach(async () => {
  await clear();
  localStorage.clear();
});
const read = async () => (await readFutureSnapshot()).state;
const sources = async () =>
  JSON.stringify(
    buildGuidanceSources({
      future: await read(),
      entries: [],
      principles: [],
      actions: [],
      graph: { ontologySchemaVersion: 2, revision: 0, objects: [], edges: [] },
    }),
  );

it('先行动再定向，暂停、解除关联、删除定向均保留独立推进和进展', async () => {
  const p = await createProgress('半马', [], '跑完 6 公里');
  const d = await saveDirection({
    title: '保持健康',
    aiVisibility: 'private',
    progressIds: [p.id],
  });
  const multi = await setProgressDirections((await read()).progress![0], [d.id], '认识跑友');
  expect(multi.directionIds).toHaveLength(2);
  await setDirectionStatus(d.id, 'paused');
  expect((await read()).progress).toEqual([multi]);
  await setDirectionProgress(d.id, [], (await read()).revision);
  expect((await read()).progress![0].directionIds).toEqual([multi.directionIds[1]]);
  await deleteDirection(multi.directionIds[1]);
  expect((await read()).progress![0]).toMatchObject({ directionIds: [], notes: p.notes });
});
it('编辑名称不置顶，拒绝过期写入，结束后只读，恢复可更新，备份保留完整轨迹', async () => {
  const p = await createProgress('书', [], '看完一章');
  const renamed = await updateProgress(p, { kind: 'rename', text: '读书' });
  expect(lastActivity(renamed)).toBe(p.createdAt);
  await expect(deleteProgress(p)).rejects.toThrow();
  const ended = await updateProgress(renamed, { kind: 'end' });
  await expect(
    updateProgress(ended, { kind: 'edit', id: p.notes[0].id, text: '覆盖' }),
  ).rejects.toThrow();
  const active = await updateProgress(ended, { kind: 'restore' });
  const next = await updateProgress(active, { kind: 'append', text: '改成读两页' });
  expect(next.notes[0].kind).toBe('pivot');
  expect(stateFrom(mergeFutureBackup(emptyFutureState(), await read(), 'merge')).progress).toEqual([
    next,
  ]);
  await deleteProgress(next);
  expect(progressView(await read()).items).toEqual([]);
});
it('旧行动只读预览和迁移后均私密，完成效果与进展只保留一次', async () => {
  const d = await saveDirection({
    title: '公开定向',
    aiVisibility: 'allowed',
    nextStep: '秘密步骤',
  });
  await recordAdvance(d.id, '秘密观察');
  expect(await sources()).not.toContain('秘密');
  expect((await read()).directions[0].currentStep?.text).toBe('秘密步骤');
  await adjustCurrentStep(d.id, '秘密改名');
  await completeCurrentStep(d.id);
  const done = (await read()).events.at(-1)!;
  await followUpCompletion(d.id, done.id, { kind: 'effect', text: '秘密效果' });
  const snapshot = await read();
  const preview = progressView(snapshot).items[0];
  expect(preview.legacyTitles?.map((t) => t.nextStep)).toEqual(['秘密步骤', '秘密改名']);
  expect(snapshot.progress).toBeUndefined();
  expect(preview.notes.map((n) => n.content)).toEqual(['秘密效果', '秘密观察']);
  expect(await sources()).not.toContain('秘密');
  await deleteDirection(d.id);
  expect(progressView(await read()).items).toEqual([
    { ...preview, directionIds: [], updatedAt: expect.any(Number) },
  ]);
});
it('授权和撤销推进不改变私密定向的可见性', async () => {
  const p = await createProgress('读书', [], '已读三章', '个人定向');
  expect(await sources()).not.toContain('已读三章');
  const visible = await updateProgress(p, { kind: 'visibility' });
  expect(await sources()).toContain('已读三章');
  expect(await sources()).not.toContain('个人定向');
  await updateProgress(visible, { kind: 'visibility' });
  expect(await sources()).not.toContain('已读三章');
});
