import { describe, expect, it } from 'vitest';
import { answerAvatarEvidence, resolvePatternCorrection } from './avatarEvidenceDialogue';
import { buildGuidanceSources } from './avatarGuidanceSources';
import { aiPrivacyToken } from './aiPrivacy';
import { emptyFutureState } from './futureDomain';
import type { Progress } from '../types/futureDirection';
import { cognition, evidenceGraph } from '../tests/fixtures/avatarOntology';
import type { DiaryEntry, Principle } from '../types';
const pattern = cognition();
const entry: DiaryEntry = {
  id: 'e',
  title: '准备',
  content: '提前整理材料，仍出现了遗漏。',
  tags: [],
  createdAt: 1,
  aiVisibility: 'allowed' as const,
  isLocked: false,
};
const secondEntry = { ...entry, id: 'e2', createdAt: 86400001 };
const graph = evidenceGraph([pattern], [entry, secondEntry]);
const principle: Principle = {
  id: 'rule',
  text: '先列检查清单',
  year: 2026,
  createdAt: 1,
  showOnHome: true,
  aiVisibility: 'allowed',
  sourcePatternIds: ['p'],
  confidence: 0.62,
};
describe('Avatar evidence answers', () => {
  it('uses only current, fully authorized practice-derived principles from the matching snapshot', () => {
    const question = '我有哪些原则？';
    const progress: Progress = {
      id: 'progress',
      title: '推进名称',
      directionIds: [],
      aiVisibility: 'allowed',
      createdAt: 1,
      updatedAt: 2,
      notes: [{ id: 'note', kind: 'advance', createdAt: 2, content: '进展原文' }],
    };
    const linked = { ...principle, sourcePatternIds: undefined, derivedFromPracticeIds: ['note'] };
    const current = {
      ...linked,
      id: 'revision',
      supersedesPrincipleId: linked.id,
      revisionKind: 'correction' as const,
      text: '事先核对交付时间',
    };
    const principles = [current, linked];
    const snapshot = (items: Progress[]) => {
      const future = { ...emptyFutureState(), progress: items };
      return {
        privacyToken: aiPrivacyToken([], future, [], principles, graph),
        sources: buildGuidanceSources({ entries: [], actions: [], principles, graph, future }),
      };
    };
    const allowed = snapshot([progress]);
    const revoked = snapshot([{ ...progress, aiVisibility: 'private' }]);
    const noAccess = '目前没有可供查询的原则。';
    const answer = (authorization?: typeof allowed) =>
      answerAvatarEvidence(question, graph, principles, [], 'zh', authorization);
    expect(answer(allowed)).toContain(current.text);
    expect(answer(allowed)).not.toMatch(/推进名称|进展原文|先列检查清单/);
    expect(answer()).toBe(noAccess);
    expect(answer(snapshot([]))).toBe(noAccess);
    expect(answer(revoked)).toBe(noAccess);
    expect(answer({ ...revoked, sources: allowed.sources })).toBe(noAccess);
  });
  it('excludes unconfirmed conclusions and narrations are not hijacked', () => {
    expect(
      answerAvatarEvidence('我今天按原则提前准备了材料', graph, [], [entry, secondEntry]),
    ).toBeNull();
    const answer = answerAvatarEvidence(
      '我有哪些模式？',
      evidenceGraph(
        [
          pattern,
          { ...pattern, id: 'pending', status: 'candidate', statement: '未认可' },
          { ...pattern, id: 'rejected', status: 'rejected', statement: '不符合' },
        ],
        [entry, secondEntry],
      ),
      [],
      [entry, secondEntry],
    );
    expect(answer).toContain(pattern.statement);
    expect(answer).not.toContain('未认可');
    expect(answer).not.toContain('不符合');
  });
  it('resolves principle evidence through confirmed patterns and reports actual outcomes', () => {
    const answer = answerAvatarEvidence(
      '原则有哪些证据，什么情况适用？',
      graph,
      [principle],
      [
        secondEntry,
        {
          ...entry,
          principleFeedback: [{ principleId: 'rule', outcome: 'unhelpful', createdAt: 1 }],
        },
      ],
    );
    expect(answer).toContain(entry.content);
    expect(answer).toContain('没有帮助');
    expect(answer).toContain('尚未明确适用情境');
    expect(answer).not.toContain('62%');
  });
  it('answers a private-only query without suggesting that nothing was saved or offering a follow-up', () => {
    const hidden = { ...principle, aiVisibility: 'private' as const };
    expect(answerAvatarEvidence('我有哪些原则？', graph, [hidden], [entry, secondEntry])).toBe(
      '目前没有可供查询的原则。',
    );
    expect(
      answerAvatarEvidence('What are my principles?', graph, [hidden], [entry, secondEntry], 'en'),
    ).toBe('No principles are available for this search.');
  });
  it('does not invent lost, sampled, or time-locked evidence', () => {
    for (const entries of [
      [],
      [{ ...entry, isSample: true }],
      [{ ...entry, isLocked: true }],
      [{ ...entry, isEncrypted: true }],
      [{ ...entry, unlockAt: Date.now() + 100000 }],
    ]) {
      const answer = answerAvatarEvidence('模式的证据是什么？', graph, [], entries);
      expect(answer).toContain('目前还没有你认可的模式');
      expect(answer).not.toContain(entry.content);
    }
  });
});

describe('pattern correction selection', () => {
  it('keeps ordinal selection tied to the offered IDs after reordering', () => {
    const other = { ...pattern, id: 'other', statement: '另一个模式' };
    expect(resolvePatternCorrection('1', [other, pattern], ['p', 'other']).target?.id).toBe('p');
  });
  it('does not redirect a missing or invalid ordinal to the last remaining pattern', () => {
    expect(resolvePatternCorrection('1', [pattern], ['deleted', 'p']).target).toBeUndefined();
    expect(resolvePatternCorrection('0', [pattern], ['p']).target).toBeUndefined();
    expect(resolvePatternCorrection('9', [pattern], ['p']).target).toBeUndefined();
  });
});
