import { selectAvatarOntologyContext } from './avatarOntologyContext';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import type { Principle } from '../types';
import { permittedPrincipleIds } from './principleRevision';
import type { AvatarOntologySnapshot } from './avatarOntologyStore';
import { avatarOntologyTransaction, readFreshAvatarSnapshot } from './avatarOntologyTransaction';
import { AVATAR_ONTOLOGY_KEY } from './avatarOntologyKey';
import { VaultConflictError } from './vaultTransaction';
import { withAvatarSession } from './avatarOntologySessionGuard';
import { stateFrom } from './futureDomain';
import type { FutureState } from '../types/future';
import type { ActionItem } from '../types';
import type { DiaryEntry } from '../types';
import type { ChatMessage } from '../types/avatarChat';
import { DiaryStorageKeys } from './diaryStorage';

export type AIVisibility = 'private' | 'allowed';
export { canAIReadEntry } from './aiEntryAccess';
import { canAIReadEntry } from './aiEntryAccess';

// Conservative context boundary: changes to record permissions invalidate prior
// conversation context. Keep the transcript locally, never silently re-authorize it.
export const aiPrivacyToken = (
  entries: DiaryEntry[],
  future?: FutureState,
  actions: ActionItem[] = [],
  principles: Principle[] = [],
  graph: AvatarOntologySnapshot = { ontologySchemaVersion: 2, revision: 0, objects: [], edges: [] },
) => ontologyPrivacyToken(graph, entries, future, actions, principles);
export const isAIMessageAllowed = (
  message: ChatMessage,
  entries: DiaryEntry[],
  token = aiPrivacyToken(entries),
) =>
  (message.role === 'assistant'
    ? message.aiPrivacyToken === token
    : isPrivacyContextCompatible(message.aiPrivacyToken, token)) &&
  !(message.references ?? []).some(
    (ref) => !entries.some((e) => e.id === ref.entryId && canAIReadEntry(e)),
  );
export async function readAIPrivacy() {
  // Read/decrypt all permissions in one guarded snapshot. In particular Future and
  // actions may be encrypted envelopes, never plain objects from accountIdb.
  // This read must not initialize/migrate Avatar: NOW/Past/Future remain usable
  // while a legacy Avatar is waiting for password setup.
  let initialToken: string | undefined;
  return withAvatarSession((assertCurrent) =>
    readFreshAvatarSnapshot(
      () =>
        avatarOntologyTransaction(
          [
            AVATAR_ONTOLOGY_KEY,
            DiaryStorageKeys.entries,
            DiaryStorageKeys.future,
            DiaryStorageKeys.actions,
            DiaryStorageKeys.principles,
          ],
          (values) => {
            assertCurrent();
            const entries = (values[DiaryStorageKeys.entries] ?? []) as DiaryEntry[];
            const graph = values[AVATAR_ONTOLOGY_KEY] as AvatarOntologySnapshot | undefined;
            const token = aiPrivacyToken(
              entries,
              values[DiaryStorageKeys.future] as FutureState | undefined,
              (values[DiaryStorageKeys.actions] ?? []) as ActionItem[],
              (values[DiaryStorageKeys.principles] ?? []) as Principle[],
              values[AVATAR_ONTOLOGY_KEY] as AvatarOntologySnapshot | undefined,
            );
            // Session autosaves may invalidate the graph bytes without changing consent.
            // A permission change must fail closed, even when a fresh read is available.
            if (initialToken !== undefined && initialToken !== token)
              throw new VaultConflictError();
            initialToken = token;
            return {
              entries,
              token,
              cognitiveContext: graph ? selectAvatarOntologyContext(graph, entries, token) : [],
            };
          },
          true,
          undefined,
          assertCurrent,
        ),
      assertCurrent,
    ),
  );
}
export async function assertAIPrivacyUnchanged(token: string) {
  if ((await readAIPrivacy()).token !== token)
    throw new Error('记录的 AI 权限已变化，请重新发起请求');
}

function isLineageConsentIntact(
  graph: AvatarOntologySnapshot,
  start: import('../features/avatar/types').CognitiveObject,
): boolean {
  const objectsById = new Map(graph.objects.map((item) => [item.id, item]));
  const visited = new Set<string>();
  const stack = [start];
  while (stack.length) {
    const current = stack.pop()!;
    if (visited.has(current.id)) continue;
    visited.add(current.id);
    if (
      !current.privacy.aiVisible ||
      current.status === 'rejected' ||
      current.privacy.traceabilityDegraded
    ) {
      return false;
    }
    for (const edge of graph.edges) {
      if (edge.type === 'SUPERSEDES' && edge.toId === current.id) {
        const successor = objectsById.get(edge.fromId);
        if (!successor) return false;
        stack.push(successor);
      }
    }
  }
  return true;
}

/** Keep prior authorized sources as conservative dependencies; additions, private-only
 * edits, confirmed viewpoint revisions/reinforcements, and non-revoking content edits
 * do not revoke consent. Any revocation, re-consent, lock, deletion, or private revision
 * fails closed. */
export function isPrivacyContextCompatible(previous: string | undefined, current: string): boolean {
  if (!previous) return false;
  if (previous === current) return true;
  try {
    const before = JSON.parse(previous);
    const after = JSON.parse(current);
    if (
      !Array.isArray(before) ||
      !Array.isArray(after) ||
      before.length !== 7 ||
      after.length !== 7 ||
      !['ai-consent-v3', 'ai-consent-v4', 'ai-consent-v5', 'ai-consent-v6'].includes(before[0]) ||
      after[0] !== before[0] ||
      typeof before[4] !== 'number' ||
      typeof after[4] !== 'number'
    )
      return false;
    // Independently authored statements remain usable after a restore.
    // Derived replies require the exact snapshot above, including the restore generation.
    return [1, 2, 5, 6].every((index) => {
      if (!Array.isArray(before[index]) || !Array.isArray(after[index])) return false;
      const beforeRows = before[index] as unknown[];
      const afterRows = after[index] as unknown[];
      return beforeRows.every((row: unknown) => {
        if (!Array.isArray(row) || typeof row[0] !== 'string' || typeof row[1] !== 'boolean')
          return false;
        if (!row[1]) return true;
        if (index === 1) {
          return afterRows.some(
            (next) =>
              Array.isArray(next) && next[0] === row[0] && next[1] === true && next[2] === row[2],
          );
        }
        if (index === 2) {
          return afterRows.some(
            (next) =>
              Array.isArray(next) &&
              next[0] === row[0] &&
              (next.length >= 6 ? next[5] === true : next[1] === true),
          );
        }
        if (index === 5) {
          const requiredCount = beforeRows.filter(
            (item) =>
              Array.isArray(item) && item[0] === row[0] && item[1] === true && item[2] === row[2],
          ).length;
          const survivingCount = afterRows.filter(
            (next) =>
              Array.isArray(next) && next[0] === row[0] && next[1] === true && next[2] === row[2],
          ).length;
          return survivingCount >= requiredCount;
        }
        if (index === 6) {
          return afterRows.some(
            (next) =>
              Array.isArray(next) &&
              next[0] === row[0] &&
              next[1] === true &&
              next[2] === row[2] &&
              next[3] === row[3],
          );
        }
        return afterRows.some((next: unknown) => JSON.stringify(next) === JSON.stringify(row));
      });
    });
  } catch {
    return false;
  }
}

/** Pure v2 token builder: never reads or prunes legacy stores. */
export function ontologyPrivacyToken(
  graph: AvatarOntologySnapshot,
  entries: DiaryEntry[],
  future?: FutureState,
  actions: ActionItem[] = [],
  principles: Principle[] = [],
): string {
  const digest = (value: unknown) =>
    bytesToHex(sha256(new TextEncoder().encode(JSON.stringify(value))));
  future = stateFrom(future, actions);
  const permitted = permittedPrincipleIds(principles);
  // Old replies may quote corrected wording as current. A correction invalidates
  // those replies, while a permitted evolution can be used as dated context.
  for (const p of principles)
    if (p.revisionKind === 'correction' && p.supersedesPrincipleId)
      permitted.delete(p.supersedesPrincipleId);
  const ordered = (rows: unknown[][]) =>
    rows.sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  return JSON.stringify([
    'ai-consent-v6',
    ordered(
      principles.map((p) => [
        p.id,
        permitted.has(p.id),
        p.aiConsentAt ?? 0,
        permitted.has(p.id)
          ? digest([p.text, p.createdAt, p.revisionKind, p.supersedesPrincipleId])
          : null,
      ]),
    ),
    ordered(
      graph.objects.map((o) => [
        o.id,
        o.privacy.aiVisible && o.status === 'confirmed',
        o.updatedAt,
        o.status,
        // Fingerprint source-dependent content without carrying private text in context.
        bytesToHex(
          sha256(
            new TextEncoder().encode(
              JSON.stringify([
                o.statement,
                o.validity,
                o.privacy,
                graph.edges.filter((e) => e.fromId === o.id),
              ]),
            ),
          ),
        ),
        isLineageConsentIntact(graph, o),
      ]),
    ),
    graph.restoreEpoch ? [['restore', true, graph.restoreEpoch]] : [],
    future?.revision ?? 0,
    ordered(
      [...(future?.directions ?? []), ...(future?.progress ?? []), ...actions].map((v) => [
        v.id,
        v.aiVisibility === 'allowed',
        v.aiConsentAt ?? 0,
        v.updatedAt ?? 0,
        v.aiVisibility === 'allowed'
          ? digest([v, future?.events.filter((event) => event.directionId === v.id)])
          : null,
      ]),
    ),
    ordered(
      entries
        .filter((e) => !e.isSample)
        .map((e) => [
          e.id,
          canAIReadEntry(e),
          e.aiConsentAt ?? 0,
          e.aiSourceSessionId ?? '',
          // A permitted source can be edited without changing its consent fields.
          // Bind in-flight requests to the exact authoritative source bytes too.
          bytesToHex(
            sha256(
              new TextEncoder().encode(
                JSON.stringify(
                  canAIReadEntry(e)
                    ? [
                        e.title,
                        e.content,
                        e.tags,
                        e.createdAt,
                        e.updatedAt ?? e.createdAt,
                        e.reflection ?? '',
                        (e.supplements ?? [])
                          .filter((s) => !s.isEncrypted)
                          .map((s) => [s.id, s.createdAt, s.content]),
                      ]
                    : null,
                ),
              ),
            ),
          ),
        ]),
    ),
  ]);
}
