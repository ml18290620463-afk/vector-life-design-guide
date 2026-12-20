import { beforeEach, expect, it } from 'vitest';
import { clear, set } from 'idb-keyval';
import { useAppStore } from '../stores/appStore';
import { cognition } from '../tests/fixtures/avatarOntology';
import { AVATAR_ONTOLOGY_KEY } from './avatarOntologyKey';
import { inspectAvatarMemoryHealth, readAvatarPendingInbox } from './avatarDecayScheduler';
import { readAvatarOntology } from './avatarOntologyStore';

beforeEach(async () => {
  await clear();
  localStorage.clear();
  useAppStore.setState({ isUnlocked: true, masterPassword: null });
});

it('expires a candidate at exactly 24 hours and preserves its evidence', async () => {
  const candidate = cognition({
    id: 'old-candidate',
    lineageId: 'old-candidate',
    status: 'candidate',
    confirmedAt: undefined,
    createdAt: new Date(0).toISOString(),
  });
  const graph = { ontologySchemaVersion: 2 as const, revision: 0, objects: [candidate], edges: [] };
  await set(AVATAR_ONTOLOGY_KEY, graph);
  await inspectAvatarMemoryHealth(86400000 - 1);
  expect((await readAvatarOntology()).objects).toEqual([candidate]);
  await inspectAvatarMemoryHealth(86400000);
  expect((await readAvatarOntology()).objects).toEqual([
    { ...candidate, status: 'rejected', privacy: { ...candidate.privacy, aiVisible: false } },
  ]);
  expect(await readAvatarPendingInbox()).toEqual([]);
  expect((await readAvatarOntology()).revision).toBe(1);
});
