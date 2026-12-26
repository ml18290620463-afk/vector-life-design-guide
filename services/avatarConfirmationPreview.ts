import { validateAvatarOntology } from './avatarOntologyValidation';
import { ontologyPrivacyToken } from './aiPrivacy';
import type { ActionItem, Principle, DiaryEntry } from '../types';
import type { FutureState } from '../types/future';
import { AVATAR_ONTOLOGY_KEY } from './avatarOntologyKey';
import { avatarOntologyTransaction, readFreshAvatarSnapshot } from './avatarOntologyTransaction';
import { withAvatarSession } from './avatarOntologySessionGuard';
import { DiaryStorageKeys as K } from './diaryStorage';
/** Conservative preview binding includes source content as well as permissions.
 * This is a local comparison token, never an authorization credential sent to a provider. */
export function avatarConfirmationToken(values: Record<string, unknown>): string {
  return JSON.stringify([
    values[AVATAR_ONTOLOGY_KEY],
    values[K.entries] ?? [],
    values[K.future] ?? null,
    values[K.actions] ?? [],
    values[K.principles] ?? [],
  ]);
}

export async function readAvatarConfirmationPreview() {
  return withAvatarSession((assertCurrent) =>
    readFreshAvatarSnapshot(
      () =>
        avatarOntologyTransaction(
          [AVATAR_ONTOLOGY_KEY, K.entries, K.future, K.actions, K.principles],
          (values) => {
            assertCurrent();
            const graph = values[AVATAR_ONTOLOGY_KEY];
            validateAvatarOntology(graph);
            const entries = (values[K.entries] ?? []) as DiaryEntry[];
            const future = values[K.future] as FutureState | undefined;
            const actions = (values[K.actions] ?? []) as ActionItem[];
            const principles = (values[K.principles] ?? []) as Principle[];
            return structuredClone({
              graph,
              entries,
              future,
              actions,
              principles,
              token: avatarConfirmationToken(values),
              privacyToken: ontologyPrivacyToken(graph, entries, future, actions, principles),
            });
          },
          true,
          undefined,
          assertCurrent,
        ),
      assertCurrent,
    ),
  );
}
