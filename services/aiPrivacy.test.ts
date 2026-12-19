import type { AvatarOntologySnapshot } from './avatarOntologyStore';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { clear, set } from 'idb-keyval';
import type { DiaryEntry, ActionItem, Principle } from '../types';
import type { ChatMessage } from '../types/avatarChat';
import { cognition, evidenceGraph } from '../tests/fixtures/avatarOntology';
import {
  aiPrivacyToken,
  canAIReadEntry,
  isAIMessageAllowed,
  ontologyPrivacyToken,
} from './aiPrivacy';
import { selectAvatarOntologyContext } from './avatarOntologyContext';
import { sanitizeDiaryEntry } from './diaryDataRead';
import { DiaryStorageKeys } from './diaryStorage';
import { buildGuidanceSources } from './avatarGuidanceSources';
import { chatWithAvatar, extractAvatarFacts } from '../features/avatar/api/avatar';

const entry = (patch: Partial<DiaryEntry> = {}): DiaryEntry => ({
  id: 'entry',
  title: '记录',
  content: 'AUTHORIZED_SENTINEL',
  tags: [],
  createdAt: 1,
  isLocked: false,
  aiVisibility: 'allowed',
  aiConsentAt: 1,
  ...patch,
});
const message = (entries: DiaryEntry[], patch: Partial<ChatMessage> = {}): ChatMessage => ({
  id: 'message',
  role: 'user',
  type: 'text',
  content: '当前问题',
  created_at: new Date().toISOString(),
  aiPrivacyToken: aiPrivacyToken(entries),
  ...patch,
});
beforeEach(async () => {
  await clear();
  localStorage.clear();
});
afterEach(() => vi.unstubAllGlobals());

describe('AI consent boundary', () => {
  it.each([
    { aiVisibility: undefined },
    { aiVisibility: 'private' as const },
    { isLocked: true },
    { isEncrypted: true },
    { isSample: true },
    { unlockAt: Date.now() + 100000 },
  ])('blocks unauthorized or inaccessible records: %o', (patch) => {
    expect(canAIReadEntry(entry(patch))).toBe(false);
  });
  it('defaults legacy and malformed permissions to private', () => {
    expect(sanitizeDiaryEntry({ id: 'old' }).aiVisibility).toBe('private');
    expect(sanitizeDiaryEntry({ id: 'old', aiVisibility: true }).aiVisibility).toBe('private');
    expect(sanitizeDiaryEntry(entry()).aiVisibility).toBe('allowed');
  });
  it('invalidates old conversations on revoke and reallow, while ignoring order', () => {
    const entries = [entry(), entry({ id: 'other' })];
    const old = message(entries);
    expect(isAIMessageAllowed(old, entries.slice().reverse())).toBe(true);
    expect(
      isAIMessageAllowed(old, [entry({ aiVisibility: 'private', aiConsentAt: 2 }), entries[1]]),
    ).toBe(false);
    expect(isAIMessageAllowed(old, [entry({ aiConsentAt: 3 }), entries[1]])).toBe(false);
    expect(isAIMessageAllowed({ ...old, aiPrivacyToken: undefined }, entries)).toBe(false);
  });
  it('blocks private, missing, and indirect derived evidence', () => {
    const originals = [entry(), entry({ id: 'entry2', createdAt: 86400001 })];
    const pattern = cognition({ id: 'pattern', statement: 'PRIVATE_PATTERN' });
    const memory = cognition({
      id: 'memory',
      domain: 'about_me',
      category: 'preferences_boundaries',
      statement: 'PRIVATE_MEMORY',
      origin: 'user_manual',
    });
    const graph = evidenceGraph([pattern, memory], originals);
    const principles: Principle[] = [
      {
        id: 'principle',
        aiVisibility: 'allowed',
        text: 'PRIVATE_PRINCIPLE',
        sourcePatternIds: ['pattern'],
        year: 2026,
        createdAt: 1,
        showOnHome: false,
      },
    ];
    const actions: ActionItem[] = [
      {
        id: 'action',
        title: 'PRIVATE_ACTION',
        aiVisibility: 'allowed',
        principleId: 'principle',
        status: 'active',
        createdAt: 1,
      },
    ];
    const input = { graph, principles, actions };
    const allowed = buildGuidanceSources({ ...input, entries: originals });
    expect(allowed.map((s) => s.id)).toEqual(
      expect.arrayContaining(['pattern', 'principle', 'action', 'memory']),
    );
    for (const entries of [
      originals.map((e) => ({ ...e, aiVisibility: 'private' as const })),
      [],
    ]) {
      expect(buildGuidanceSources({ ...input, entries })).toEqual([]);
    }
    const privatePrinciple = buildGuidanceSources({
      ...input,
      principles: [{ ...principles[0], aiVisibility: 'private' }],
      entries: originals,
    }).map((s) => s.id);
    expect(privatePrinciple).not.toContain('principle');
    expect(privatePrinciple).not.toContain('action');
    expect(
      buildGuidanceSources({
        ...input,
        graph: {
          ...graph,
          objects: [pattern, { ...memory, privacy: { ...memory.privacy, aiVisible: false } }],
        },
        entries: originals,
      }).map((s) => s.id),
    ).not.toContain('memory');
    const token = aiPrivacyToken(originals, undefined, actions, principles, graph);
    expect(token).not.toContain('PRIVATE_MEMORY');
    expect(token).not.toContain('AUTHORIZED_SENTINEL');
    expect(
      aiPrivacyToken(originals, undefined, actions, principles, {
        ...graph,
        objects: [{ ...pattern, statement: 'changed' }, memory],
      }),
    ).not.toBe(token);
  });
  it('invalidates a conversation when principle or memory consent changes', () => {
    const principles = [
      {
        id: 'p',
        text: '原则',
        year: 2026,
        createdAt: 1,
        showOnHome: false,
        aiVisibility: 'allowed' as const,
        aiConsentAt: 1,
      },
    ];
    const graph: AvatarOntologySnapshot = {
      ontologySchemaVersion: 2,
      revision: 1,
      edges: [],
      objects: [
        {
          id: 'm',
          schemaVersion: 2,
          domain: 'about_me',
          category: 'preferences_boundaries',
          statement: '记忆',
          status: 'confirmed',
          validity: { mode: 'long_term', validFrom: '2026-01-01T00:00:00.000Z' },
          privacy: { sensitivity: 'normal', aiVisible: true, traceabilityDegraded: false },
          evidenceGate: {
            requiresMultiSourceGate: false,
            independentExperienceCount: 0,
            distinctUserMessageCount: 1,
            distinctDateCount: 1,
            distinctSessionCount: 1,
            isReadyForConfirmation: true,
          },
          confidenceScore: 1,
          reinforcementCount: 0,
          version: 1,
          lineageId: 'm',
          origin: 'user_manual',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
          confirmedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    };
    const old = aiPrivacyToken([entry()], undefined, [], principles, graph);
    expect(
      aiPrivacyToken(
        [entry()],
        undefined,
        [],
        [{ ...principles[0], aiVisibility: 'private', aiConsentAt: 2 }],
        graph,
      ),
    ).not.toBe(old);
    expect(
      aiPrivacyToken([entry()], undefined, [], principles, {
        ...graph,
        objects: [
          { ...graph.objects[0], privacy: { ...graph.objects[0].privacy, aiVisible: false } },
        ],
      }),
    ).not.toBe(old);
    expect(
      aiPrivacyToken([entry()], undefined, [], [{ ...principles[0], aiConsentAt: 3 }], graph),
    ).not.toBe(old);
  });
  it('filters stale messages and memories before the network request', async () => {
    const entries = [entry()];
    await set(DiaryStorageKeys.entries, entries);
    const fetchMock = vi
      .fn()
      .mockResolvedValue({ ok: true, json: async () => ({ reply: '回复' }) });
    vi.stubGlobal('fetch', fetchMock);
    const memories = buildGuidanceSources({
      entries,
      graph: evidenceGraph([], []),
      principles: [],
      actions: [],
    });
    await chatWithAvatar(
      [
        message(entries, { content: 'AUTHORIZED_SENTINEL' }),
        message(entries, { content: 'PRIVATE_SENTINEL', aiPrivacyToken: 'expired' }),
      ],
      [
        ...memories,
        {
          id: 'stale',
          kind: '背景',
          module: 'past',
          text: 'PRIVATE_SENTINEL',
          aiPrivacyToken: 'expired',
        },
      ],
    );
    const body = fetchMock.mock.calls[0][1].body as string;
    expect(body).toContain('AUTHORIZED_SENTINEL');
    expect(body).not.toContain('PRIVATE_SENTINEL');
    expect(body).not.toContain('aiPrivacyToken');
  });
  it('does not call chat or extraction with stale user context', async () => {
    await set(DiaryStorageKeys.entries, [entry({ aiVisibility: 'private' })]);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const old = [message([entry()])];
    await expect(chatWithAvatar(old, [])).rejects.toThrow('新的对话');
    await expect(extractAvatarFacts(old, [])).rejects.toThrow('新的对话');
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('rejects a response when access is revoked while it is in flight', async () => {
    const entries = [entry()];
    await set(DiaryStorageKeys.entries, entries);
    let finish!: (value: unknown) => void;
    const fetchMock = vi.fn(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const request = chatWithAvatar([message(entries)], []);
    const rejected = expect(request).rejects.toThrow('AI 权限已变化');
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    await set(DiaryStorageKeys.entries, [entry({ aiVisibility: 'private', aiConsentAt: 2 })]);
    finish({ ok: true, json: async () => ({ reply: '不应采用的旧回复' }) });
    await rejected;
  });
});

it('preserves old chat when unrelated records are added or private records are changed', () => {
  const old = message([entry(), entry({ id: 'private', aiVisibility: 'private' })]);
  expect(isAIMessageAllowed(old, [entry(), entry({ id: 'new' })])).toBe(true);
  expect(
    isAIMessageAllowed(old, [
      entry(),
      entry({ id: 'private', aiVisibility: 'private', aiConsentAt: 99 }),
    ]),
  ).toBe(true);
});
it('still blocks removal and locking of an old authorized source even without explicit citations', () => {
  const old = message([entry()]);
  expect(isAIMessageAllowed(old, [])).toBe(false);
  expect(isAIMessageAllowed(old, [entry({ isLocked: true })])).toBe(false);
});

it('retrieves a revised cognition B (and drops A) after superseding A, while blocking both upon revocation', () => {
  const baseEntries = [entry()];
  const graph0: AvatarOntologySnapshot = {
    ontologySchemaVersion: 2,
    revision: 1,
    objects: [],
    edges: [],
    sessions: [],
  };
  const m1: ChatMessage = {
    id: 'm1',
    role: 'user',
    type: 'text',
    content: '我习惯一个人安静工作',
    created_at: '2026-01-01T00:00:00.000Z',
    aiPrivacyToken: ontologyPrivacyToken(graph0, baseEntries),
  };
  const objA = cognition({
    id: 'obj-a',
    domain: 'about_me',
    category: 'preferences_boundaries',
    statement: '我习惯一个人安静工作',
    origin: 'extracted_from_chat',
    lineageId: 'obj-a',
    version: 1,
  });
  const graphWithA: AvatarOntologySnapshot = {
    ontologySchemaVersion: 2,
    revision: 2,
    objects: [objA],
    edges: [
      {
        id: 'e-a',
        schemaVersion: 2,
        type: 'EVIDENCED_BY',
        fromId: 'obj-a',
        toId: 'm1',
        createdAt: '2026-01-01T00:00:00.000Z',
        sourceKind: 'chat_user_message',
        sessionId: 's1',
        userMessageIndex: 0,
        verbatimQuote: '我习惯一个人安静工作',
        quoteVerifiedByServer: true,
        sourceOccurredAt: '2026-01-01T00:00:00.000Z',
        lastKnownSourceState: 'accessible',
      },
    ],
    sessions: [
      {
        id: 's1',
        mode: 'general',
        context: { mode: 'general', source: 'global' },
        messages: [m1],
        references: [],
        createdAt: 1,
        updatedAt: 1,
      },
    ],
  };

  // User speaks m2 while objA is confirmed and AI-visible.
  const m2: ChatMessage = {
    id: 'm2',
    role: 'user',
    type: 'text',
    content: '现在讨论方案时更需要同伴碰撞',
    created_at: '2026-01-02T00:00:00.000Z',
    aiPrivacyToken: ontologyPrivacyToken(graphWithA, baseEntries),
  };
  const objB = cognition({
    id: 'obj-b',
    domain: 'about_me',
    category: 'preferences_boundaries',
    statement: '讨论方案时我更需要同伴碰撞',
    origin: 'extracted_from_chat',
    lineageId: 'obj-a',
    version: 2,
  });
  const graphWithB: AvatarOntologySnapshot = {
    ontologySchemaVersion: 2,
    revision: 3,
    objects: [{ ...objA, status: 'superseded', updatedAt: '2026-01-02T00:00:00.000Z' }, objB],
    edges: [
      ...graphWithA.edges,
      {
        id: 'e-b',
        schemaVersion: 2,
        type: 'EVIDENCED_BY',
        fromId: 'obj-b',
        toId: 'm2',
        createdAt: '2026-01-02T00:00:00.000Z',
        sourceKind: 'chat_user_message',
        sessionId: 's1',
        userMessageIndex: 1,
        verbatimQuote: '现在讨论方案时更需要同伴碰撞',
        quoteVerifiedByServer: true,
        sourceOccurredAt: '2026-01-02T00:00:00.000Z',
        lastKnownSourceState: 'accessible',
      },
      {
        id: 'sup-ba',
        schemaVersion: 2,
        type: 'SUPERSEDES',
        fromId: 'obj-b',
        toId: 'obj-a',
        createdAt: '2026-01-02T00:00:00.000Z',
        confirmedByUserAt: '2026-01-02T00:00:00.000Z',
        revisionReason: '观点细化更新',
      },
    ],
    sessions: [
      {
        ...graphWithA.sessions![0],
        messages: [m1, m2],
      },
    ],
  };

  const tokenAfterRevision = ontologyPrivacyToken(graphWithB, baseEntries);
  const activeAfterRevision = selectAvatarOntologyContext(
    graphWithB,
    baseEntries,
    tokenAfterRevision,
  );
  expect(activeAfterRevision.map(({ object }) => object.id)).toEqual(['obj-b']);

  // Non-revoking Future progress updates and Past typo fixes must not wipe out chat memories.
  const futureEdited: import('../types/future').FutureState = {
    schemaVersion: 2,
    revision: 9,
    directions: [
      {
        id: 'd1',
        title: '推进中',
        status: 'active',
        currentStep: null,
        aiVisibility: 'allowed',
        aiConsentAt: 1,
        createdAt: 1,
        updatedAt: 999,
      },
    ],
    progress: [
      {
        id: 'p1',
        title: '新进展',
        directionIds: ['d1'],
        aiVisibility: 'allowed',
        aiConsentAt: 1,
        notes: [],
        createdAt: 1,
        updatedAt: 999,
      },
    ],
    events: [],
  };
  const typoEditedEntries = [entry({ content: 'AUTHORIZED_SENTINEL_TYPO_FIXED', updatedAt: 999 })];
  const tokenAfterCrossModuleEdits = ontologyPrivacyToken(
    graphWithB,
    typoEditedEntries,
    futureEdited,
  );
  expect(
    selectAvatarOntologyContext(graphWithB, typoEditedEntries, tokenAfterCrossModuleEdits).map(
      ({ object }) => object.id,
    ),
  ).toEqual(['obj-b']);

  // Revoking B (private or rejected) blocks both A and B and invalidates old messages that saw A.
  const graphWithPrivateB: AvatarOntologySnapshot = {
    ...graphWithB,
    objects: [graphWithB.objects[0], { ...objB, privacy: { ...objB.privacy, aiVisible: false } }],
  };
  const tokenAfterPrivateB = ontologyPrivacyToken(graphWithPrivateB, baseEntries);
  expect(selectAvatarOntologyContext(graphWithPrivateB, baseEntries, tokenAfterPrivateB)).toEqual(
    [],
  );
  expect(isAIMessageAllowed(m2, baseEntries, tokenAfterPrivateB)).toBe(false);

  // Revoking the underlying diary record also blocks B.
  const revokedEntries = [entry({ aiVisibility: 'private', aiConsentAt: 2 })];
  const tokenAfterEntryRevoke = ontologyPrivacyToken(graphWithB, revokedEntries);
  expect(selectAvatarOntologyContext(graphWithB, revokedEntries, tokenAfterEntryRevoke)).toEqual(
    [],
  );
});

it('rejects a previous reply after restoring a revoked, corrected or ambiguous principle', () => {
  const source: Principle = {
    id: 'early',
    text: '原来的说法',
    year: 2026,
    createdAt: 1,
    showOnHome: false,
    aiVisibility: 'allowed',
    aiConsentAt: 1,
  };
  const next: Principle = {
    ...source,
    id: 'new',
    text: '现在的说法',
    supersedesPrincipleId: source.id,
    revisionKind: 'evolution',
  };
  const revoked: Principle = { ...next, aiVisibility: 'private' };
  const token = (principles: Principle[]) => aiPrivacyToken([], undefined, [], principles);
  const old = message([], { aiPrivacyToken: token([source]) });
  expect(isAIMessageAllowed(old, [], token([source, next]))).toBe(true);
  expect(isAIMessageAllowed(old, [], token([source, revoked]))).toBe(false);
  expect(
    isAIMessageAllowed(old, [], token([source, { ...next, revisionKind: 'correction' }])),
  ).toBe(false);
  expect(isAIMessageAllowed(old, [], token([source, next, { ...next, id: 'fork' }]))).toBe(false);
  expect(
    isAIMessageAllowed(
      old,
      [],
      token([source, revoked, { ...next, id: 'third', supersedesPrincipleId: next.id }]),
    ),
  ).toBe(false);
});
