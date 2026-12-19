import { useCallback, type Dispatch, type SetStateAction, type MutableRefObject } from 'react';
import type {
  PatternPrincipleLink,
  PatternPrincipleLinkStatus,
  PatternPrincipleRelation,
  Principle,
  PrincipleApplication,
} from '../types';
import { getDiaryStorageKeys } from '../services/diaryStorage';
import { generateSecureId } from '../services/idGenerator';
import { sanitizePatternPrincipleLink, sanitizePrinciple } from '../services/diaryDataRead';
import { DEFAULT_PRINCIPLE_CONFIDENCE } from '../services/experienceFeedback';
import { commitArrayDelta } from '../services/vaultTransaction';
import { commitPrincipleRevision, commitPrincipleUpdate } from '../services/principleUpdate';
import type { PrincipleRevisionKind } from '../services/principleRevision';
import { makePatternPrincipleLink } from './diaryPatternLinks';

type Options = {
  userId: string | undefined;
  principles: Principle[];
  patternPrincipleLinks: PatternPrincipleLink[];
  principlesRef: MutableRefObject<Principle[]>;
  linksRef: MutableRefObject<PatternPrincipleLink[]>;
  setPrinciples: Dispatch<SetStateAction<Principle[]>>;
  setPatternPrincipleLinks: Dispatch<SetStateAction<PatternPrincipleLink[]>>;
};

export function useDiaryPrinciples({
  userId,
  principles,
  patternPrincipleLinks,
  principlesRef,
  linksRef,
  setPrinciples,
  setPatternPrincipleLinks,
}: Options) {
  const persistPrinciples = useCallback(
    async (next: Principle[]) => {
      const saved = await commitArrayDelta(
        getDiaryStorageKeys(userId).principles,
        principlesRef.current,
        next,
        undefined,
        sanitizePrinciple,
      );
      principlesRef.current = saved;
      setPrinciples(saved);
    },
    [userId, principlesRef, setPrinciples],
  );

  const persistPatternPrincipleLinks = useCallback(
    async (next: PatternPrincipleLink[]) => {
      const saved = await commitArrayDelta(
        getDiaryStorageKeys(userId).patternPrincipleLinks,
        linksRef.current,
        next,
      );
      linksRef.current = saved;
      setPatternPrincipleLinks(saved);
    },
    [userId, linksRef, setPatternPrincipleLinks],
  );

  const addPrinciple = useCallback(
    async (
      text: string,
      year: number,
      showOnHome: boolean = false,
      derivedFromEntryIds: string[] = [],
      application?: PrincipleApplication,
      sourcePatternIds: string[] = [],
      tags: string[] = [],
      derivedFromPracticeIds: string[] = [],
      aiVisibility: 'private' | 'allowed' = 'private',
    ) => {
      const newPrinciple: Principle = {
        aiVisibility,
        aiConsentAt: Date.now(),
        id: generateSecureId(),
        text,
        tags:
          tags.length > 0 ? [...new Set(tags.map((tag) => tag.trim()).filter(Boolean))] : undefined,
        year,
        createdAt: Date.now(),
        showOnHome,
        derivedFromEntryIds:
          derivedFromEntryIds.length > 0 ? [...new Set(derivedFromEntryIds)] : undefined,
        derivedFromPracticeIds:
          derivedFromPracticeIds.length > 0 ? [...new Set(derivedFromPracticeIds)] : undefined,
        application,
        sourcePatternIds: sourcePatternIds.length > 0 ? [...new Set(sourcePatternIds)] : undefined,
        confidence: DEFAULT_PRINCIPLE_CONFIDENCE,
        recallCount: 0,
        helpfulCount: 0,
        partialCount: 0,
        unhelpfulCount: 0,
      };
      const uniquePatternIds = [
        ...new Set(sourcePatternIds.map((id) => id.trim()).filter(Boolean)),
      ];
      const nextPrinciples = [
        {
          ...newPrinciple,
          sourcePatternIds: uniquePatternIds.length ? uniquePatternIds : undefined,
        },
        ...principles,
      ];
      const existingPairs = new Set(
        patternPrincipleLinks.map((link) => `${link.patternId}:${link.principleId}`),
      );
      const nextLinks = [
        ...uniquePatternIds
          .filter((patternId) => !existingPairs.has(`${patternId}:${newPrinciple.id}`))
          .map((patternId) => makePatternPrincipleLink(patternId, newPrinciple.id)),
        ...patternPrincipleLinks,
      ];
      await persistPrinciples(nextPrinciples);
      if (uniquePatternIds.length > 0) await persistPatternPrincipleLinks(nextLinks);
      return newPrinciple.id;
    },
    [patternPrincipleLinks, persistPatternPrincipleLinks, principles, persistPrinciples],
  );

  const deletePrinciple = useCallback(
    async (id: string) => {
      await persistPrinciples(principles.filter((principle) => principle.id !== id));
      // Principles are derived output, never original evidence in the v2 ontology.
      const now = Date.now();
      const nextLinks = patternPrincipleLinks.map((link) =>
        link.principleId === id ? { ...link, status: 'inactive' as const, updatedAt: now } : link,
      );
      if (nextLinks.some((link, index) => link !== patternPrincipleLinks[index])) {
        await persistPatternPrincipleLinks(nextLinks);
      }
    },
    [patternPrincipleLinks, persistPatternPrincipleLinks, principles, persistPrinciples],
  );

  const addPatternPrincipleLink = useCallback(
    async (
      patternId: string,
      principleId: string,
      relation: PatternPrincipleRelation = 'adjust',
      status: PatternPrincipleLinkStatus = 'confirmed',
    ) => {
      const safePatternId = patternId.trim();
      const safePrincipleId = principleId.trim();
      if (!safePatternId || !safePrincipleId) return;
      const pairKey = `${safePatternId}:${safePrincipleId}`;
      const now = Date.now();
      const existing = patternPrincipleLinks.find(
        (link) => `${link.patternId}:${link.principleId}` === pairKey,
      );
      const nextLinks = existing
        ? patternPrincipleLinks.map((link) =>
            link.id === existing.id
              ? { ...link, relation, status, updatedAt: now, createdBy: link.createdBy ?? 'user' }
              : link,
          )
        : [
            makePatternPrincipleLink(safePatternId, safePrincipleId, relation, status),
            ...patternPrincipleLinks,
          ];
      await persistPatternPrincipleLinks(nextLinks);
    },
    [patternPrincipleLinks, persistPatternPrincipleLinks],
  );

  const updatePatternPrincipleLink = useCallback(
    async (updatedLink: PatternPrincipleLink) => {
      const sanitized = sanitizePatternPrincipleLink({ ...updatedLink, updatedAt: Date.now() });
      if (!sanitized) return;
      await persistPatternPrincipleLinks(
        patternPrincipleLinks.map((link) => (link.id === sanitized.id ? sanitized : link)),
      );
    },
    [patternPrincipleLinks, persistPatternPrincipleLinks],
  );

  const removePatternPrincipleLink = useCallback(
    async (id: string) => {
      const now = Date.now();
      await persistPatternPrincipleLinks(
        patternPrincipleLinks.map((link) =>
          link.id === id ? { ...link, status: 'inactive', updatedAt: now } : link,
        ),
      );
    },
    [patternPrincipleLinks, persistPatternPrincipleLinks],
  );

  const updatePrinciple = useCallback(
    async (updatedPrinciple: Principle) => {
      const saved = await commitPrincipleUpdate(
        updatedPrinciple,
        principlesRef.current,
        linksRef.current,
        userId,
      );
      principlesRef.current = saved.principles;
      linksRef.current = saved.links;
      setPrinciples(saved.principles);
      setPatternPrincipleLinks(saved.links);
    },
    [userId, principlesRef, linksRef, setPrinciples, setPatternPrincipleLinks],
  );

  const revisePrinciple = useCallback(
    async (
      original: Principle,
      text: string,
      revisionKind: PrincipleRevisionKind,
      consent?: Pick<Principle, 'aiVisibility' | 'aiConsentAt' | 'application'>,
    ) => {
      const revisedAt = Date.now();
      const successor: Principle = {
        ...original,
        aiVisibility: 'private',
        ...consent,
        id: generateSecureId('principle'),
        text: text.trim(),
        year: new Date(revisedAt).getFullYear(),
        createdAt: revisedAt,
        supersedesPrincipleId: original.id,
        revisionKind,
        revisedAt,
        confidence: DEFAULT_PRINCIPLE_CONFIDENCE,
        recallCount: 0,
        appliedFeedbackEntryIds: undefined,
        helpfulCount: 0,
        partialCount: 0,
        unhelpfulCount: 0,
        lastFeedbackAt: undefined,
      };
      const saved = await commitPrincipleRevision(
        original,
        successor,
        principlesRef.current,
        linksRef.current,
        userId,
      );
      principlesRef.current = saved.principles;
      linksRef.current = saved.links;
      setPrinciples(saved.principles);
      setPatternPrincipleLinks(saved.links);
    },
    [userId, principlesRef, linksRef, setPrinciples, setPatternPrincipleLinks],
  );

  return {
    addPrinciple,
    deletePrinciple,
    addPatternPrincipleLink,
    updatePatternPrincipleLink,
    removePatternPrincipleLink,
    updatePrinciple,
    revisePrinciple,
  };
}
