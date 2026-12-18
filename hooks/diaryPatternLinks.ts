import type {
  PatternPrincipleLink,
  PatternPrincipleLinkStatus,
  PatternPrincipleRelation,
  Principle,
} from '../types';
import { generateSecureId } from '../services/idGenerator';

export const makePatternPrincipleLink = (
  patternId: string,
  principleId: string,
  relation: PatternPrincipleRelation = 'adjust',
  status: PatternPrincipleLinkStatus = 'confirmed',
): PatternPrincipleLink => {
  const now = Date.now();
  return {
    id: generateSecureId('pattern-principle-link'),
    patternId,
    principleId,
    relation,
    status,
    createdBy: 'user',
    createdAt: now,
    updatedAt: now,
  };
};

export const linksFromLegacySourcePatternIds = (
  sourcePrinciples: Principle[],
): PatternPrincipleLink[] =>
  sourcePrinciples.flatMap((principle) =>
    [...new Set(principle.sourcePatternIds ?? [])]
      .filter((patternId) => patternId.trim().length > 0)
      .map((patternId) => makePatternPrincipleLink(patternId, principle.id, 'adjust', 'confirmed')),
  );

export const mergePatternPrincipleLinks = (
  storedLinks: PatternPrincipleLink[],
  legacyLinks: PatternPrincipleLink[],
): PatternPrincipleLink[] => {
  const byPair = new Map<string, PatternPrincipleLink>();
  legacyLinks.forEach((link) => {
    byPair.set(`${link.patternId}:${link.principleId}`, link);
  });
  storedLinks.forEach((link) => {
    byPair.set(`${link.patternId}:${link.principleId}`, link);
  });
  return [...byPair.values()].sort((a, b) => b.updatedAt - a.updatedAt);
};
