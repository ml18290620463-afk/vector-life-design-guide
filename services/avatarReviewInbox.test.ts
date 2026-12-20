import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clear } from 'idb-keyval';
import { useAppStore } from '../stores/appStore';
import { ontologyPrivacyToken } from './aiPrivacy';
import { attestAvatarExtraction } from './avatarExtractionReceipt';
import {
  initializeAvatarOntology,
  persistAvatarOntologySession,
  readAvatarOntology,
} from './avatarOntologyStore';
import {
  commitAvatarReviewBatch,
  confirmAvatarReviewProposal,
  decideAvatarReviewProposal,
  readAvatarReviewInbox,
} from './avatarReviewInbox';

beforeEach(async () => {
  await clear();
  localStorage.clear();
  useAppStore.setState({ masterPassword: null, isUnlocked: true });
  await initializeAvatarOntology();
  await persistAvatarOntologySession(0, {
    id: 's1',
    mode: 'general',
    context: { mode: 'general', source: 'global' },
    createdAt: 1,
    updatedAt: 2,
    references: [],
    messages: [
      {
        aiPrivacyToken: ontologyPrivacyToken(await readAvatarOntology(), []),
        id: 'm1',
        role: 'user',
        type: 'text',
        content: '写作时我需要完全安静的环境',
        created_at: '2026-01-01T00:00:00.000Z',
      },
    ],
  });
});

async function verifiedCandidate() {
  return attestAvatarExtraction({
    kind: 'preference' as const,
    statement: '写作时我需要完全安静的环境',
    aiPrivacyToken: ontologyPrivacyToken(await readAvatarOntology(), []),
    evidenceAnchors: [
      {
        sourceId: 'm1',
        userMessageIndex: 0,
        verbatimQuote: '写作时我需要完全安静的环境',
        sourceOccurredAt: '2026-01-01T00:00:00.000Z',
      },
    ],
  });
}

describe('local encrypted avatar review inbox', () => {
  it('persists verified proposals and session cursors across reads without writing ontology yet', async () => {
    const candidate = await verifiedCandidate();
    const committed = await commitAvatarReviewBatch({
      sessionId: 's1',
      lastUserMessageId: 'm1',
      lastUserMessageCount: 1,
      items: [
        {
          extraction: candidate,
          domain: 'about_me',
          category: 'preferences_boundaries',
        },
      ],
    });
    expect(committed.addedCount).toBe(1);
    expect((await readAvatarOntology()).objects).toHaveLength(0);

    const reloaded = await readAvatarReviewInbox();
    expect(reloaded.proposals).toHaveLength(1);
    expect(reloaded.proposals[0]).toMatchObject({
      status: 'pending',
      statement: '写作时我需要完全安静的环境',
    });
    expect(reloaded.cursors.s1.lastUserMessageId).toBe('m1');
  });

  it('rejects unattested cloned candidates', async () => {
    const forged = structuredClone(await verifiedCandidate());
    await expect(
      commitAvatarReviewBatch({
        sessionId: 's1',
        lastUserMessageId: 'm1',
        lastUserMessageCount: 1,
        items: [
          {
            extraction: forged,
            domain: 'about_me',
            category: 'preferences_boundaries',
          },
        ],
      }),
    ).rejects.toThrow('服务端核验');
    expect((await readAvatarReviewInbox()).proposals).toHaveLength(0);
  });

  it('confirms a persisted proposal atomically into the ontology graph and supports rejection', async () => {
    const candidate = await verifiedCandidate();
    const { inbox } = await commitAvatarReviewBatch({
      sessionId: 's1',
      lastUserMessageId: 'm1',
      lastUserMessageCount: 1,
      items: [
        {
          extraction: candidate,
          domain: 'about_me',
          category: 'preferences_boundaries',
        },
      ],
    });
    const proposalId = inbox.proposals[0].id;
    const confirmed = await confirmAvatarReviewProposal({
      proposalId,
      aiVisible: false,
    });
    expect(confirmed.becameConfirmed).toBe(true);
    expect(confirmed.inbox.proposals[0].status).toBe('confirmed');
    const graph = await readAvatarOntology();
    expect(graph.objects).toHaveLength(1);
    expect(graph.objects[0]).toMatchObject({
      status: 'confirmed',
      statement: '写作时我需要完全安静的环境',
      privacy: { aiVisible: false },
    });

    // Empty batch still advances cursor without adding proposals.
    const emptyBatch = await commitAvatarReviewBatch({
      sessionId: 's1',
      lastUserMessageId: 'm2',
      lastUserMessageCount: 2,
      items: [],
    });
    expect(emptyBatch.addedCount).toBe(0);
    expect(emptyBatch.inbox.cursors.s1.lastUserMessageId).toBe('m2');

    // Rejection marks pending proposal rejected without touching ontology.
    const second = attestAvatarExtraction({
      ...(await verifiedCandidate()),
      statement: '早上思考更清晰',
    });
    const staged2 = await commitAvatarReviewBatch({
      sessionId: 's1',
      lastUserMessageId: 'm3',
      lastUserMessageCount: 3,
      items: [{ extraction: second, domain: 'about_me', category: 'preferences_boundaries' }],
    });
    const rejected = await decideAvatarReviewProposal(staged2.inbox.proposals[0].id, 'rejected');
    expect(rejected.proposals[0].status).toBe('rejected');
    expect((await readAvatarOntology()).objects).toHaveLength(1);
  });
});

it('rejects an expired dialog even before refreshing the inbox, then settles exactly once', async () => {
  const { inbox } = await commitAvatarReviewBatch({
    sessionId: 's1',
    lastUserMessageId: 'm1',
    lastUserMessageCount: 1,
    items: [
      {
        extraction: await verifiedCandidate(),
        domain: 'about_me',
        category: 'preferences_boundaries',
      },
    ],
  });
  const item = inbox.proposals[0];
  const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.parse(item.createdAt) + 86400000 - 1);
  try {
    expect((await readAvatarReviewInbox()).proposals[0].status).toBe('pending');
    clock.mockReturnValue(Date.parse(item.createdAt) + 86400000);
    await expect(
      confirmAvatarReviewProposal({ proposalId: item.id, aiVisible: true }),
    ).rejects.toThrow();
    const expired = await readAvatarReviewInbox();
    expect(expired.proposals[0].status).toBe('rejected');
    expect(await readAvatarReviewInbox()).toEqual(expired);
    expect((await readAvatarOntology()).objects).toEqual([]);
  } finally {
    clock.mockRestore();
  }
});
