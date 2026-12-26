import { exportVaultBackup, importVaultBackup } from './vaultBackup';
import { isAIMessageAllowed, ontologyPrivacyToken } from './aiPrivacy';
import { rawVaultTransaction } from './vaultTransaction';
import { DiaryStorageKeys as K } from './diaryStorage';
import { beforeEach, expect, it } from 'vitest';
import { clear } from 'idb-keyval';
import { useAppStore } from '../stores/appStore';
import type { AvatarSession } from '../features/avatar/types';
import { initializeAvatarOntology, readAvatarOntology } from './avatarOntologyStore';
import { createAvatarSessionWriter, selectAvatarConversation } from './avatarOntologySessions';

const session = (id = 'chat'): AvatarSession => ({
  id,
  mode: 'general',
  context: { mode: 'general', source: 'global' },
  messages: [
    {
      id: 'user-1',
      role: 'user',
      type: 'text',
      content: '原始表达',
      created_at: '2026-11-24T00:00:00Z',
    },
  ],
  references: [],
  createdAt: 1,
  updatedAt: 1,
});
beforeEach(async () => {
  await clear();
  localStorage.clear();
  useAppStore.setState({ masterPassword: null, isUnlocked: true });
  await initializeAvatarOntology();
});
it('serializes rapid saves and preserves message indices without a legacy cache', async () => {
  const write = createAvatarSessionWriter();
  const first = session();
  const second = {
    ...first,
    updatedAt: 2,
    messages: [...first.messages, { ...first.messages[0], id: 'user-2', content: '新的表达' }],
  };
  await Promise.all([write(first), write(second)]);
  const graph = await readAvatarOntology();
  expect(graph.sessions?.[0].messages.map((message) => message.id)).toEqual(['user-1', 'user-2']);
  expect(localStorage.getItem('vector:avatar:sessions:v1')).toBeNull();
});
it('restores one source session without merging, sorting or dropping its messages', async () => {
  const write = createAvatarSessionWriter();
  await write(session('old'));
  const latest = {
    ...session('latest'),
    updatedAt: 2,
    messages: [{ ...session().messages[0], id: 'different' }],
  };
  await write(latest);
  await write({ ...session('blank'), updatedAt: 3, messages: [] });
  expect(selectAvatarConversation(await readAvatarOntology(), latest.context)).toEqual(latest);
});
it('rejects a rewrite and allows a subsequent append without swallowing the error', async () => {
  const write = createAvatarSessionWriter();
  const original = session();
  await write(original);
  await expect(write({ ...original, updatedAt: 2, messages: [] })).rejects.toThrow(
    '不得删除原始会话消息',
  );
  await write({ ...original, updatedAt: 3 });
  expect((await readAvatarOntology()).sessions?.[0].messages).toEqual(original.messages);
});
it('rejects queued saves after a lock transition', async () => {
  const write = createAvatarSessionWriter();
  const pending = write(session());
  useAppStore.setState({ isUnlocked: false });
  await expect(pending).rejects.toThrow();
  useAppStore.setState({ isUnlocked: true });
  expect((await readAvatarOntology()).sessions ?? []).toEqual([]);
});
it('retains a long conversation without trimming original message indices', async () => {
  const original = session();
  original.messages = Array.from({ length: 360 }, (_, index) => ({
    ...original.messages[0],
    id: `message-${index}`,
  }));
  await createAvatarSessionWriter()(original);
  expect(selectAvatarConversation(await readAvatarOntology(), original.context)?.messages).toEqual(
    original.messages,
  );
});

it('rejects a reply from before revoke and regrant without poisoning later saves', async () => {
  const write = createAvatarSessionWriter();
  const original = session();
  const source = {
    id: 'event',
    title: '事件',
    tags: [],
    isLocked: false,
    content: '原文',
    createdAt: 1,
    aiVisibility: 'allowed' as const,
  };
  async function revise(version: number) {
    const entry = {
      ...source,
      updatedAt: version,
      aiVisibility: version === 8 ? ('private' as const) : ('allowed' as const),
    };
    await rawVaultTransaction([K.entries], (v) => {
      v[K.entries] = [entry];
    });
    return ontologyPrivacyToken(await readAvatarOntology(), [entry]);
  }
  const old = await revise(7);
  await write(original);
  await revise(8);
  const current = await revise(9);
  const answer = (aiPrivacyToken: string) => ({
    ...original,
    updatedAt: 3,
    messages: [
      ...original.messages,
      {
        ...original.messages[0],
        role: 'assistant' as const,
        id: 'answer',
        content: '回答',
        aiPrivacyToken,
      },
    ],
  });
  await expect(write(answer(old))).rejects.toMatchObject({ indices: [1] });
  expect((await readAvatarOntology()).sessions?.[0].messages).toEqual(original.messages);
  await write(answer(current));
  expect((await readAvatarOntology()).sessions?.[0].messages).toEqual(answer(current).messages);
});

it.each(['更正', '锁定', '撤权', '删除'] as const)('在途回复遇到%s时不得写入', async (change) => {
  const source = {
    id: 'event',
    title: '',
    tags: [],
    isLocked: false,
    content: '我独立完成了报告。',
    createdAt: 1,
    aiVisibility: 'allowed' as const,
  };
  const original = session();
  const write = createAvatarSessionWriter();
  await rawVaultTransaction([K.entries], (values) => {
    values[K.entries] = [source];
  });
  const graph = await write(original);
  const token = ontologyPrivacyToken(graph, [source]);
  await rawVaultTransaction([K.entries], (values) => {
    values[K.entries] =
      change === '删除'
        ? []
        : [
            {
              ...source,
              content: change === '更正' ? source.content + '这话并不属实。' : source.content,
              isLocked: change === '锁定',
              aiVisibility: change === '撤权' ? 'private' : 'allowed',
            },
          ];
  });
  const late = {
    ...original.messages[0],
    role: 'assistant' as const,
    id: 'late',
    content: '旧结论',
    aiPrivacyToken: token,
  };
  await expect(
    write({ ...original, updatedAt: 2, messages: [...original.messages, late] }),
  ).rejects.toMatchObject({ indices: [1] });
  expect((await readAvatarOntology()).sessions?.[0].messages).toEqual(original.messages);
});

it.each(['merge', 'replace'] as const)('恢复后即使原文完全相同也拒绝旧回复 %s', async (mode) => {
  const write = createAvatarSessionWriter();
  const original = session();
  const before = await write(original);
  const late = {
    ...original.messages[0],
    id: 'late',
    role: 'assistant' as const,
    content: '旧结论',
    aiPrivacyToken: ontologyPrivacyToken(before, []),
  };
  const backup = await exportVaultBackup('test');
  await importVaultBackup(backup, mode);
  const after = await readAvatarOntology();
  expect(isAIMessageAllowed(late, [], ontologyPrivacyToken(after, []))).toBe(false);
  await expect(
    write({ ...original, updatedAt: 2, messages: [...original.messages, late] }),
  ).rejects.toMatchObject({ indices: [1] });
  expect((await readAvatarOntology()).sessions?.[0].messages).toEqual(original.messages);
});
