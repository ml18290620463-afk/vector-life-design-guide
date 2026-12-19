import type { Principle } from '../types';

/** The user, rather than the system, decides whether a new wording corrects history or records change. */
export type PrincipleRevisionKind = 'correction' | 'evolution';

export const isPrincipleRevisionKind = (value: unknown): value is PrincipleRevisionKind =>
  value === 'correction' || value === 'evolution';

const validRevision = (principle: Principle, all: Map<string, Principle>) =>
  Boolean(
    principle.supersedesPrincipleId &&
    all.has(principle.supersedesPrincipleId) &&
    isPrincipleRevisionKind(principle.revisionKind),
  );

/** Principles that should guide a present-tense response. */
export const currentPrinciples = (principles: Principle[]) => {
  const byId = new Map(principles.map((principle) => [principle.id, principle]));
  const superseded = new Set(
    principles
      .filter((principle) => validRevision(principle, byId))
      .map((principle) => principle.supersedesPrincipleId!),
  );
  return principles.filter((principle) => !superseded.has(principle.id));
};

/** A former principle remains useful only as explicitly marked historical context after an evolution. */
export const historicalEvolutionPrinciples = (principles: Principle[]) => {
  const byId = new Map(principles.map((principle) => [principle.id, principle]));
  return principles.flatMap((successor) => {
    if (!validRevision(successor, byId) || successor.revisionKind !== 'evolution') return [];
    const original = byId.get(successor.supersedesPrincipleId!);
    return original ? [{ principle: original, successor }] : [];
  });
};

/** Walk newest first. A corrupt cycle cannot loop indefinitely. */
export function revisionLineage(principles: Principle[], id: string) {
  return walkLineage(new Map(principles.map((p) => [p.id, p])), id);
}

function walkLineage(byId: Map<string, Principle>, id: string) {
  const seen = new Set<string>();
  const lineage: Principle[] = [];
  let item = byId.get(id);
  while (item && !seen.has(item.id)) {
    lineage.push(item);
    seen.add(item.id);
    if (!validRevision(item, byId)) break;
    item = byId.get(item.supersedesPrincipleId!);
  }
  return lineage;
}

/** Stable identities for links made with earlier releases, including restored backups. */
export function currentPrincipleIds(principles: Principle[]) {
  const byId = new Map(principles.map((p) => [p.id, p]));
  const latest = new Map<string, string>();
  const ambiguous = new Set<string>();
  for (const p of currentPrinciples(principles)) {
    latest.set(p.id, p.id);
    if (!p.supersedesPrincipleId) continue;
    for (const prior of walkLineage(byId, p.id).slice(1)) {
      if (latest.has(prior.id)) ambiguous.add(prior.id);
      else latest.set(prior.id, p.id);
    }
  }
  for (const id of ambiguous) latest.delete(id);
  return latest;
}

/**
 * A backup from before revision-aware consent can contain individually allowed
 * rows below a revoked head. Walk backwards from each unique head and stop at
 * the first revocation. Missing or forked history remains visible to its owner
 * but cannot establish permission to read any of its versions.
 */
export function permittedPrincipleIds(
  principles: Principle[],
  latest = currentPrincipleIds(principles),
) {
  const byId = new Map(principles.map((p) => [p.id, p]));
  const permitted = new Set<string>();
  for (const item of principles) {
    if (latest.get(item.id) !== item.id) continue;
    const history = walkLineage(byId, item.id);
    if (
      history.some(
        (p) =>
          latest.get(p.id) !== item.id ||
          ((p.supersedesPrincipleId || p.revisionKind) && !validRevision(p, byId)),
      )
    )
      continue;
    for (const row of history) {
      if (row.aiVisibility !== 'allowed') break;
      permitted.add(row.id);
    }
  }
  return permitted;
}
