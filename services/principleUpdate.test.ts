import { clear, get, set } from 'idb-keyval';
import { beforeEach, describe, expect, it } from 'vitest';
import type { PatternPrincipleLink, Principle } from '../types';
import { DiaryStorageKeys as K } from './diaryStorage';
import { applyPrincipleFeedback } from './experienceFeedback';
import { FUTURE_DRAFT_KEY } from './privateDraftKey';
import {
  createProgress,
  saveDirection,
  readFutureSnapshot,
  setDirectionPrinciple,
  setProgressPrinciple,
} from './futureRepository';
import {
  commitPrincipleDeletion,
  commitPrincipleRevision,
  commitPrincipleUpdate,
} from './principleUpdate';

const principle: Principle = {
  id: 'p',
  text: '先确认目标',
  year: 2026,
  createdAt: 1,
  showOnHome: true,
  confidence: 0.5,
};
const link: PatternPrincipleLink = {
  id: 'l',
  patternId: 'pattern',
  principleId: 'p',
  relation: 'continue',
  status: 'confirmed',
  createdBy: 'user',
  createdAt: 1,
  updatedAt: 1,
};
beforeEach(async () => {
  await clear();
  await set(K.principles, [principle]);
  await set(K.patternPrincipleLinks, [link]);
});
describe('atomic principle feedback', () => {
  it('commits counters and link validation once, including stale retries', async () => {
    await set(K.entries, [
      { id: 'e', principleFeedback: [{ principleId: 'p', outcome: 'helpful', createdAt: 5 }] },
    ]);
    const updated = applyPrincipleFeedback(principle, 'helpful', 5, 'e');
    await commitPrincipleUpdate(updated, [principle], [link]);
    await commitPrincipleUpdate(updated, [principle], [link]);
    expect(await get(K.principles)).toEqual([
      expect.objectContaining({
        confidence: 0.62,
        helpfulCount: 1,
        appliedFeedbackEntryIds: ['e'],
      }),
    ]);
    expect(await get(K.patternPrincipleLinks)).toEqual([
      expect.objectContaining({ status: 'validated', updatedAt: 5 }),
    ]);
  });
  it('does not commit either side when feedback has no saved result', async () => {
    await expect(
      commitPrincipleUpdate(
        applyPrincipleFeedback(principle, 'helpful', 5, 'missing'),
        [principle],
        [link],
      ),
    ).rejects.toThrow('未找到');
    expect(await get(K.principles)).toEqual([principle]);
    expect(await get(K.patternPrincipleLinks)).toEqual([link]);
  });
  it('preserves unrelated edits and rejects stale conflicting edits', async () => {
    const other = { ...principle, id: 'other', text: '其他原则' };
    await set(K.principles, [principle, other]);
    await commitPrincipleUpdate({ ...principle, text: '更新表达' }, [principle], [link]);
    expect(await get(K.principles)).toContainEqual(expect.objectContaining(other));
    await expect(
      commitPrincipleUpdate({ ...principle, text: '过期表达' }, [principle], [link]),
    ).rejects.toThrow('其他页面');
  });
});

describe('principle continuity', () => {
  const old: Principle = { ...principle, aiVisibility: 'allowed' };
  const next: Principle = {
    ...old,
    id: 'n',
    text: '先确认方向',
    revisionKind: 'evolution',
    supersedesPrincipleId: old.id,
    createdAt: 2,
  };
  const last: Principle = {
    ...next,
    id: 'last',
    text: '先确定方向',
    revisionKind: 'correction',
    supersedesPrincipleId: next.id,
    createdAt: 3,
    aiVisibility: 'private',
  };
  const unrelated = { ...old, id: 'other', text: '先听完' };
  beforeEach(async () => {
    localStorage.clear();
    await set(K.principles, [old, unrelated]);
  });
  it('moves links and drafts with two edits then deletes only the selected history', async () => {
    await set(K.entries, [{ id: 'entry', content: '原文' }]);
    const direction = await saveDirection({
      title: '方向',
      aiVisibility: 'private',
      sourcePrincipleId: old.id,
    });
    const action = await createProgress('持续做一件事', [direction.id], '今天开始', undefined, old);
    const draft = { fields: { text: '草稿' }, updatedAt: 10 };
    await set(FUTURE_DRAFT_KEY, {
      revision: 8,
      drafts: {
        'v2:progress:principle:p': draft,
        'v2:direction:p': draft,
        'v2:progress:new': draft,
        'v2:direction:other': draft,
      },
    });
    const first = await commitPrincipleRevision(old, next, [old], []);
    const second = await commitPrincipleRevision(first.principles[0], last, first.principles, []);
    expect(second.principles.filter((p) => p.aiVisibility === 'allowed')).toEqual([
      expect.objectContaining(unrelated),
    ]);
    const snapshot = (await readFutureSnapshot()).state;
    expect(snapshot.directions[0]).toMatchObject({ ...direction, sourcePrincipleId: last.id });
    expect(snapshot.progress?.[0]).toMatchObject({ ...action, principleIds: [last.id] });
    expect((await get(FUTURE_DRAFT_KEY)).drafts['v2:direction:last']).toEqual(draft);
    expect((await get(FUTURE_DRAFT_KEY)).drafts['v2:progress:principle:last']).toEqual(draft);
    const deleted = await commitPrincipleDeletion(last.id, second.principles, []);
    expect(deleted.principles).toEqual([expect.objectContaining(unrelated)]);
    expect(deleted.links).toHaveLength(3);
    expect(deleted.links.every((l) => l.status === 'inactive')).toBe(true);
    expect(await get(K.entries)).toEqual([{ id: 'entry', content: '原文' }]);
    expect((await get(FUTURE_DRAFT_KEY)).drafts).toEqual({
      'v2:progress:new': draft,
      'v2:direction:other': draft,
    });
    const remaining = (await readFutureSnapshot()).state;
    expect(remaining.directions[0].sourcePrincipleId).toBeUndefined();
    expect(remaining.progress?.[0]).toMatchObject({ ...action, principleIds: [] });
  });
  it('handles pre-fix double links and never duplicates or resurrects the old binding', async () => {
    await createProgress('旧版推进', [], undefined, undefined, old);
    const legacy = await get(K.future);
    legacy.progress[0].principleIds = [old.id, next.id];
    await set(K.future, legacy);
    await set(K.principles, [next, old]);
    const item = (await readFutureSnapshot()).state.progress![0];
    expect(item.principleIds).toEqual([next.id]);
    const detached = await setProgressPrinciple(item, next, false);
    expect(detached.principleIds).toEqual([]);
    const linked = await setProgressPrinciple(detached, next, true);
    await setProgressPrinciple(linked, next, true);
    expect((await get(K.future)).progress[0].principleIds).toEqual([next.id]);
    await expect(setProgressPrinciple(linked, old, true)).rejects.toThrow('原则已变更');
    await expect(createProgress('过期的选择', [], undefined, undefined, old)).rejects.toThrow(
      '原则已变更',
    );
    await expect(
      saveDirection({ title: '过期定向', aiVisibility: 'private', sourcePrincipleId: old.id }),
    ).rejects.toThrow('原则已变更');
  });
  it('never exposes a previously blocked direction or progress item by deleting its source', async () => {
    const hidden = { ...old, aiVisibility: 'private' as const };
    await set(K.principles, [hidden]);
    const direction = await saveDirection({
      title: '方向',
      aiVisibility: 'allowed',
      sourcePrincipleId: old.id,
    });
    await createProgress('练习', [], undefined, undefined, hidden);
    const state = await get(K.future);
    state.progress[0].aiVisibility = 'allowed';
    await set(K.future, state);
    await commitPrincipleDeletion(hidden.id, [hidden], []);
    const after = (await readFutureSnapshot()).state;
    expect(after.directions[0]).toMatchObject({ id: direction.id, aiVisibility: 'private' });
    expect(after.progress?.[0]).toMatchObject({ title: '练习', aiVisibility: 'private' });
    expect(after.directions[0].aiConsentAt).toBeGreaterThan(direction.aiConsentAt!);
  });
  it('keeps progress private when unlinking and preserves unrelated consent', async () => {
    const hidden = { ...old, aiVisibility: 'private' as const };
    await set(K.principles, [hidden]);
    await createProgress('另一件事', []);
    await createProgress('试着出门', [], undefined, undefined, hidden);
    const state = await get(K.future);
    for (const item of state.progress) item.aiVisibility = 'allowed';
    await set(K.future, state);
    const source = state.progress.find((p: { title: string }) => p.title === '试着出门');
    const saved = await setProgressPrinciple(source, hidden, false);
    expect(saved).toMatchObject({ aiVisibility: 'private', principleIds: [] });
    expect(saved.updatedAt).toBeGreaterThan(source.updatedAt);
    const other = (await readFutureSnapshot()).state.progress!.find((p) => p.title === '另一件事');
    expect(other?.aiVisibility).toBe('allowed');
  });
  it('guards against stale changes and removes past grants even for a visibility-only edit', async () => {
    const first = await commitPrincipleRevision(old, next, [old], []);
    expect(await get(FUTURE_DRAFT_KEY)).toBeUndefined();
    await expect(
      commitPrincipleRevision(old, { ...next, id: 'other-head' }, [old], []),
    ).rejects.toThrow('其他页面');
    await expect(commitPrincipleDeletion(old.id, [old], [])).rejects.toThrow('其他页面');
    const privateVersion = { ...first.principles[0], aiVisibility: 'private' as const };
    const updated = await commitPrincipleUpdate(privateVersion, first.principles, []);
    await expect(commitPrincipleDeletion(next.id, first.principles, [])).rejects.toThrow(
      '其他页面',
    );
    const visible = await commitPrincipleUpdate(
      { ...privateVersion, aiVisibility: 'allowed' },
      updated.principles,
      [],
    );
    expect(visible.principles.find((p) => p.id === old.id)?.aiVisibility).toBe('private');
  });
  it('does not drop shared ancestors on ambiguous imports, or partially save when a draft cannot be migrated', async () => {
    const fork = [old, next, { ...next, id: 'fork' }];
    await set(K.principles, fork);
    await expect(commitPrincipleDeletion(next.id, fork, [])).rejects.toThrow('其他页面');
    expect(await get(K.principles)).toEqual(fork);
    await set(K.principles, [old]);
    await createProgress('原样保留', [], undefined, undefined, old);
    const previous = await get(K.future);
    await set(FUTURE_DRAFT_KEY, { revision: 0, drafts: { broken: 'invalid' } });
    await expect(commitPrincipleRevision(old, next, [old], [])).rejects.toThrow('草稿格式无效');
    expect(await get(K.principles)).toEqual([old]);
    expect(await get(K.future)).toEqual(previous);
  });
});

it('does not re-grant historical access when the user reallows a private revision from an older backup', async () => {
  const earlier: Principle = { ...principle, aiVisibility: 'allowed' };
  const latest: Principle = {
    ...principle,
    id: 'current',
    supersedesPrincipleId: earlier.id,
    revisionKind: 'evolution',
    aiVisibility: 'private',
  };
  await set(K.principles, [earlier, latest]);
  const result = await commitPrincipleUpdate(
    { ...latest, aiVisibility: 'allowed', aiConsentAt: 10 },
    [earlier, latest],
    [],
  );
  expect(result.principles.filter((p) => p.aiVisibility === 'allowed').map((p) => p.id)).toEqual([
    latest.id,
  ]);
});

it('links a direction once, rejects stale replacements, and isolates a detached source', async () => {
  const other = { ...principle, id: 'other', text: '第二条' };
  await set(K.principles, [principle, other]);
  const original = await saveDirection({ title: '目标', aiVisibility: 'allowed' });
  const linked = await setDirectionPrinciple(original, principle, true);
  await expect(setDirectionPrinciple(original, other, true)).rejects.toThrow();
  await expect(setDirectionPrinciple(linked, other, true)).rejects.toThrow();
  expect((await readFutureSnapshot()).state.directions[0].sourcePrincipleId).toBe(principle.id);
  await setDirectionPrinciple(linked, principle, false);
  const detached = (await readFutureSnapshot()).state.directions[0];
  expect(detached.sourcePrincipleId).toBeUndefined();
  expect(detached.aiVisibility).toBe('private');
});
