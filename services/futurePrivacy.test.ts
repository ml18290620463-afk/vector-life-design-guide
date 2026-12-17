import { beforeEach, expect, it } from 'vitest';
import { clear } from 'idb-keyval';
import { useAppStore } from '../stores/appStore';
import {
  saveDirection,
  recordAdvance,
  recordObstacle,
  readFutureSnapshot,
} from './futureRepository';
import { evidenceGraph } from '../tests/fixtures/avatarOntology';
import { buildGuidanceSources } from './avatarGuidanceSources';
import { readAIPrivacy, assertAIPrivacyUnchanged } from './aiPrivacy';
beforeEach(async () => {
  await clear();
  localStorage.clear();
  useAppStore.setState({ isUnlocked: true, masterPassword: null });
});
const sources = async () => {
  const { state, actions } = await readFutureSnapshot();
  return buildGuidanceSources({
    entries: [],
    graph: evidenceGraph([], []),
    principles: [],
    future: state,
    actions,
  });
};
it('excludes a private direction and all of its events, then rechecks consent on every read', async () => {
  const d = await saveDirection({ title: '秘密计划', aiVisibility: 'private' });
  await recordAdvance(d.id, '秘密进展');
  await recordObstacle(d.id, '私密焦虑');
  expect(await sources()).toEqual([]);
  await saveDirection({ ...d, aiVisibility: 'allowed' });
  expect(JSON.stringify(await sources())).toContain('秘密计划');
  const token = (await readAIPrivacy()).token;
  await saveDirection({ ...d, aiVisibility: 'private' });
  expect(await sources()).toEqual([]);
  await expect(assertAIPrivacyUnchanged(token)).rejects.toThrow();
  await saveDirection({ ...d, aiVisibility: 'allowed' });
  await expect(assertAIPrivacyUnchanged(token)).rejects.toThrow();
});
