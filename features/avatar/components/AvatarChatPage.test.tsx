import {
  initializeAvatarOntology,
  readAvatarOntology,
} from '../../../services/avatarOntologyStore';
import { createAvatarSessionWriter } from '../../../services/avatarOntologySessions';
import { useAppStore } from '../../../stores/appStore';
import { clear, set } from 'idb-keyval';
import { DiaryStorageKeys } from '../../../services/diaryStorage';
import { aiPrivacyToken } from '../../../services/aiPrivacy';
import { emptyFutureState } from '../../../services/futureDomain';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import {
  act,
  cleanup,
  fireEvent,
  render as renderRaw,
  screen,
  waitFor,
} from '@testing-library/react';
import { AvatarChatPage } from './AvatarChatPage';
import type { DiaryEntry } from '../../../types';
import { cognition, evidenceGraph } from '../../../tests/fixtures/avatarOntology';
import { AVATAR_ONTOLOGY_KEY } from '../../../services/avatarOntologyKey';

async function render(ui: Parameters<typeof renderRaw>[0]) {
  const result = renderRaw(ui);
  await screen.findByRole('textbox', { name: '对话内容' });
  return result;
}

const entry = (): DiaryEntry => ({
  id: 'entry-1',
  title: '2026年7月6日13点45分',
  content: '今天客户方案被否定，我不开心。',
  createdAt: Date.parse('2026-07-06T13:45:00+08:00'),
  updatedAt: Date.parse('2026-07-06T13:45:00+08:00'),
  tags: ['心情:难过', '事件:职业发展'],
  aiVisibility: 'allowed' as const,
  isLocked: false,
});

describe('AvatarChatPage', () => {
  it('answers keyword searches from authorized text on Pages without suggesting a provider', async () => {
    vi.stubEnv('MODE', 'pages');
    const select = vi.fn();
    const record = {
      ...entry(),
      content: '桥边的白鹭在晨雾中起飞。',
      createdAt: Date.now() - 1000,
    };
    const hidden = {
      ...record,
      id: 'hidden',
      content: '白鹭的私密信息',
      aiVisibility: 'private' as const,
    };
    const view = (allowed: boolean) => (
      <AvatarChatPage
        pastEntries={[{ ...record, aiVisibility: allowed ? 'allowed' : 'private' }, hidden]}
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        onSelectEntry={select}
        showToast={vi.fn()}
        hostedModelStatus="unconfigured"
        launchContext={{ mode: 'general', source: 'global' }}
      />
    );
    try {
      const chat = await render(view(true));
      const ask = () => {
        fireEvent.change(screen.getByRole('textbox', { name: '对话内容' }), {
          target: { value: '白鹭' },
        });
        fireEvent.click(screen.getByRole('button', { name: '发送' }));
      };
      expect(screen.queryByText('分身模型设置')).toBeNull();
      ask();
      expect(await screen.findByText(/「桥边的白鹭在晨雾中起飞。」/)).toBeTruthy();
      expect(screen.queryByText('整理本段记忆')).toBeNull();
      expect(screen.queryByText(/私密信息/)).toBeNull();
      expect(screen.queryByText(/所选资料将发送/)).toBeNull();
      fireEvent.click(screen.getByText(/查看经历/));
      fireEvent.click(screen.getByRole('button', { name: record.title }));
      expect(select).toHaveBeenCalledWith(record.id);
      chat.rerender(view(false));
      expect(screen.queryByText(/在晨雾中起飞/)).toBeNull();
      expect(screen.queryByText(/查看经历/)).toBeNull();
      expect(screen.getByText('白鹭')).toBeTruthy();
      expect(screen.getByText('来源已变更，回复已隐藏。')).toBeTruthy();
      ask();
      expect(await screen.findByText(/没有匹配项/)).toBeTruthy();
      expect(screen.queryByText(/在晨雾中起飞/)).toBeNull();
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
    }
  });
  it('answers practice-derived principle questions locally and stops after the progress becomes private', async () => {
    const view = (aiVisibility: 'allowed' | 'private') => (
      <AvatarChatPage
        pastEntries={[]}
        principles={[
          {
            id: 'rule',
            text: '先走五分钟再做决定',
            aiVisibility: 'allowed',
            derivedFromPracticeIds: ['note'],
            year: 2026,
            createdAt: 2,
            showOnHome: false,
          },
        ]}
        future={{
          ...emptyFutureState(),
          progress: [
            {
              id: 'progress',
              title: '临时计划',
              directionIds: [],
              aiVisibility,
              createdAt: 1,
              updatedAt: 2,
              notes: [
                { id: 'note', kind: 'advance', createdAt: 2, content: '只显示原则，保留进展原文' },
              ],
            },
          ],
        }}
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        showToast={vi.fn()}
        launchContext={{ mode: 'general', source: 'global' }}
      />
    );
    const chat = await render(view('allowed'));
    const ask = () => {
      fireEvent.change(screen.getByRole('textbox', { name: '对话内容' }), {
        target: { value: '我有哪些原则？' },
      });
      fireEvent.click(screen.getByRole('button', { name: '发送' }));
    };
    ask();
    const reply = await screen.findByText(/你保留的原则：.*先走五分钟再做决定/);
    expect(reply.textContent).not.toMatch(/临时计划|保留进展原文/);
    chat.rerender(view('private'));
    expect(screen.queryByText(/先走五分钟再做决定/)).toBeNull();
    ask();
    expect(await screen.findByText('目前没有可供查询的原则。')).toBeTruthy();
    expect(fetch).not.toHaveBeenCalled();
  });
  it('shows local model settings without an error dialog when no key is configured', async () => {
    const onOpenSettings = vi.fn();
    await render(
      <AvatarChatPage
        pastEntries={[]}
        onBack={vi.fn()}
        onOpenSettings={onOpenSettings}
        showToast={vi.fn()}
        launchContext={{ mode: 'general', source: 'global' }}
      />,
    );
    expect(screen.queryByText(/已授权的记录可在本机查询|本机尚未连接模型/)).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '分身模型设置' }));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });
  it('opens only accessible local records without granting AI access', async () => {
    const onSelectEntry = vi.fn();
    const local = { ...entry(), aiVisibility: 'private' as const };
    const entries = [
      local,
      { ...entry(), id: 'locked', isLocked: true, createdAt: Date.now() },
      { ...entry(), id: 'future', unlockAt: Date.now() + 60000, createdAt: Date.now() },
    ];
    await render(
      <AvatarChatPage
        pastEntries={entries}
        onSelectEntry={onSelectEntry}
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        showToast={vi.fn()}
        launchContext={{ mode: 'general', source: 'global' }}
      />,
    );
    expect(screen.queryByText(/可查看的本地记录/)).toBeNull();
    expect(screen.queryByRole('button', { name: /查看最近一条/ })).toBeNull();
    expect(screen.queryByText(local.content)).toBeNull();
    expect(local.aiVisibility).toBe('private');
  });

  it('keeps 37MB settings out of the UI and uses silent LLM query expansion when local recall misses', async () => {
    const indirectEntry = {
      ...entry(),
      id: 'indirect-1',
      content: '周会时被临时加需求，整个人僵住了，晚上很累。',
    };
    await set(DiaryStorageKeys.entries, [indirectEntry]);
    const fetchMock = vi.mocked(fetch);
    const jsonResponse = (data: unknown, status = 200) =>
      new Response(JSON.stringify(data), {
        status,
        headers: { 'Content-Type': 'application/json' },
      });
    fetchMock.mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/v1/avatar/recall/expand') {
        const body = JSON.parse(String(init?.body ?? '{}'));
        expect(body.question).toContain('职场');
        expect(JSON.stringify(body)).not.toContain('临时加需求');
        return jsonResponse({ terms: ['临时加需求', '僵住'] });
      }
      if (url === '/api/v1/avatar/chat') {
        const body = JSON.parse(String(init?.body ?? '{}'));
        expect(JSON.stringify(body.memories)).toContain('临时加需求');
        return jsonResponse({ reply: '你在周会被临时加需求时容易失去掌控感。' });
      }
      return jsonResponse({ reply: 'ok' });
    });
    await render(
      <AvatarChatPage
        pastEntries={[indirectEntry]}
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        showToast={vi.fn()}
        launchContext={{ mode: 'general', source: 'global' }}
      />,
    );
    expect(screen.queryByText(/首次需下载约 37 MB/)).toBeNull();
    fireEvent.change(screen.getByRole('textbox', { name: '对话内容' }), {
      target: { value: '我在职场什么时候容易失去掌控感？' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^发送$/ }));
    await screen.findByText('你在周会被临时加需求时容易失去掌控感。');
  });

  it('degrades silently to local retrieval when recall expansion fails without showing technical banners', async () => {
    await set(DiaryStorageKeys.entries, [entry()]);
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/v1/avatar/recall/expand') {
        return new Response(JSON.stringify({ error: 'upstream_down' }), {
          status: 502,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ reply: '继续正常回复。' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    await render(
      <AvatarChatPage
        pastEntries={[entry()]}
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        showToast={vi.fn()}
        launchContext={{ mode: 'general', source: 'global' }}
      />,
    );
    fireEvent.change(screen.getByRole('textbox', { name: '对话内容' }), {
      target: { value: '去年那段工作经历有什么变化？' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^发送$/ }));
    await screen.findByText('继续正常回复。');
    expect(screen.queryByText(/语义检索暂不可用|本地语义模型/)).toBeNull();
  });

  it('does not save unchanged conversations again when vault refresh recreates props', async () => {
    await createAvatarSessionWriter()({
      id: 'stable-chat',
      mode: 'general',
      context: { mode: 'general', source: 'global' },
      messages: [
        {
          id: 'user-stable',
          role: 'user',
          type: 'text',
          content: '我喜欢安静',
          created_at: '2026-11-24T00:00:00Z',
        },
      ],
      references: [],
      createdAt: 1,
      updatedAt: 1,
    });
    const ui = () => (
      <AvatarChatPage
        pastEntries={[]}
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        showToast={vi.fn()}
        launchContext={{ mode: 'general', source: 'global' }}
      />
    );
    const view = await render(ui());
    await waitFor(async () =>
      expect((await readAvatarOntology()).sessions?.[0].updatedAt).toBeGreaterThan(1),
    );
    const revision = (await readAvatarOntology()).revision;
    for (let refresh = 0; refresh < 3; refresh++) {
      view.rerender(ui());
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 25));
      });
    }
    expect((await readAvatarOntology()).revision).toBe(revision);
  });

  it('keeps verified statistics when a mixed advice request fails to reach a model', async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: false,
      json: async () => ({ error: 'model_not_configured' }),
    } as Response);
    await set(DiaryStorageKeys.entries, [{ ...entry(), content: '我很痛苦' }]);
    await render(
      <AvatarChatPage
        pastEntries={[{ ...entry(), content: '我很痛苦' }]}
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        showToast={vi.fn()}
        launchContext={{ mode: 'general', source: 'global' }}
      />,
    );
    fireEvent.change(screen.getByRole('textbox', { name: '对话内容' }), {
      target: { value: '痛苦多少次，请给我建议' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^发送$/ }));
    await waitFor(async () => expect(fetch).toHaveBeenCalled());
    await waitFor(async () =>
      expect(screen.getByRole('alert').textContent).toContain('尚未连接语言模型'),
    );
    expect(screen.getAllByText(/1 条/).length).toBeGreaterThan(0);
    const call = vi.mocked(fetch).mock.calls.find(([url]) => url === '/api/v1/avatar/chat');
    const payload = JSON.parse(String(call?.[1]?.body));
    expect(payload.messages.at(-1).content).toContain('已核验统计');
    expect(payload.messages.at(-1).content).toContain('1 条');
  });
  beforeEach(async () => {
    await clear();
    localStorage.clear();
    useAppStore.setState({ masterPassword: null, isUnlocked: true });
    await initializeAvatarOntology();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, json: async () => ({ reply: '模型返回的回复' }) }),
    );
  });
  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  it('renders avatar assistant intro and accepts user input', async () => {
    await set(DiaryStorageKeys.entries, [entry()]);
    await render(
      <AvatarChatPage
        pastEntries={[entry()]}
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        showToast={vi.fn()}
      />,
    );

    expect(screen.queryByText(/生成记录/)).toBeNull();

    fireEvent.change(screen.getByRole('textbox', { name: '对话内容' }), {
      target: { value: '今天客户方案被否定，我不开心' },
    });
    fireEvent.click(screen.getByText('发送'));

    expect(screen.getAllByText('今天客户方案被否定，我不开心').length).toBeGreaterThan(0);
    expect(screen.queryByText('发送记录')).toBeNull();
    await screen.findByText('模型返回的回复');
  });

  it('shows connection failures outside the dialogue and retries without duplicating the user message', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, json: async () => ({ error: 'model_not_configured' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ reply: '连接成功，继续聊吧。' }) });
    vi.stubGlobal('fetch', fetchMock);
    await set(DiaryStorageKeys.entries, []);
    await initializeAvatarOntology();
    await render(
      <AvatarChatPage
        pastEntries={[]}
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        showToast={vi.fn()}
        launchContext={{ mode: 'general', source: 'global' }}
      />,
    );
    fireEvent.change(screen.getByRole('textbox', { name: '对话内容' }), {
      target: { value: '叶子为什么是绿色？' },
    });
    fireEvent.click(screen.getByText('发送'));
    expect((await screen.findByRole('alert')).textContent).toContain('尚未连接语言模型');
    fireEvent.click(screen.getByText('重试回复'));
    expect(await screen.findByText('连接成功，继续聊吧。')).toBeTruthy();
    expect(screen.getAllByText('叶子为什么是绿色？')).toHaveLength(1);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).messages.at(-1).content).toBe(
      '叶子为什么是绿色？',
    );
  });

  it('drops a failed reply on revocation without losing the local question or retrying it', async () => {
    const allowed = entry();
    const hidden = { ...allowed, aiVisibility: 'private' as const };
    await set(DiaryStorageKeys.entries, [allowed]);
    const chat = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, json: async () => ({ error: 'model_not_configured' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ reply: '新的回复' }) });
    vi.mocked(fetch).mockImplementation(async (url, init) => {
      if (url === '/api/v1/avatar/chat') return chat(JSON.parse(String(init?.body)));
      if (url === '/api/v1/avatar/recall/expand') return new Response('{"terms":[]}');
      throw new Error('Unexpected request');
    });
    const page = (record: DiaryEntry) => (
      <AvatarChatPage
        pastEntries={[record]}
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        showToast={vi.fn()}
        launchContext={{ mode: 'general', source: 'global' }}
      />
    );
    const view = await render(page(allowed));
    const send = (value: string) => {
      fireEvent.change(screen.getByRole('textbox', { name: '对话内容' }), { target: { value } });
      fireEvent.click(screen.getByRole('button', { name: '发送' }));
    };
    const question = '叶子为什么是绿色？';
    send(question);
    await screen.findByRole('button', { name: '重试回复' });
    expect(chat).toHaveBeenCalledTimes(1);
    await set(DiaryStorageKeys.entries, [hidden]);
    view.rerender(page(hidden));
    await waitFor(() => expect(screen.queryByRole('button', { name: '重试回复' })).toBeNull());
    expect(screen.queryByText(/尚未连接语言模型/)).toBeNull();
    expect(screen.getByText(question)).toBeTruthy();
    expect(chat).toHaveBeenCalledTimes(1);
    send('请解释一下光合作用。');
    await screen.findByText('新的回复');
    expect(chat).toHaveBeenCalledTimes(2);
    const request = JSON.stringify(chat.mock.calls[1][0]);
    expect(request).not.toContain(allowed.content);
    expect(request).not.toContain(question);
    expect(request).toContain('请解释一下光合作用。');
  });

  it('keeps streamed partial text after a failure and retries the same user turn', async () => {
    const sse = (events: string[]) =>
      new Response(
        new ReadableStream<Uint8Array>({
          start(controller) {
            for (const event of events) controller.enqueue(new TextEncoder().encode(event));
            controller.close();
          },
        }),
        { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
      );
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        sse([
          'event: delta\ndata: {"text":"先给你一部分"}\n\n',
          'event: error\ndata: {"error":"model_timeout","partialReply":"先给你一部分"}\n\n',
        ]),
      )
      .mockResolvedValueOnce(sse(['event: done\ndata: {"reply":"完整回复"}\n\n']));
    vi.stubGlobal('fetch', fetchMock);
    await set(DiaryStorageKeys.entries, []);
    await render(
      <AvatarChatPage
        pastEntries={[]}
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        showToast={vi.fn()}
        launchContext={{ mode: 'general', source: 'global' }}
      />,
    );
    fireEvent.change(screen.getByRole('textbox', { name: '对话内容' }), {
      target: { value: '昨天会议让我很困扰，请解释一下' },
    });
    fireEvent.click(screen.getByText('发送'));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText('昨天会议让我很困扰，请解释一下')).toBeTruthy();
    fireEvent.click(screen.getByText('重试回复'));
    expect(await screen.findByText('完整回复')).toBeTruthy();
    expect(screen.getAllByText('昨天会议让我很困扰，请解释一下')).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each([false, true])(
    'routes choices through the model and preserves follow-ups (history: %s)',
    async (withHistory) => {
      await set(DiaryStorageKeys.entries, withHistory ? [entry()] : []);
      await render(
        <AvatarChatPage
          pastEntries={withHistory ? [entry()] : []}
          onBack={vi.fn()}
          onOpenSettings={vi.fn()}
          showToast={vi.fn()}
          launchContext={{ mode: 'general', source: 'global' }}
        />,
      );
      const question = withHistory
        ? '结合过去的模式和依据，客户方案被否定，我该不该换工作？'
        : '客户方案被否定，我要不要换工作？';
      fireEvent.change(screen.getByRole('textbox', { name: '对话内容' }), {
        target: { value: question },
      });
      fireEvent.click(screen.getByText('发送'));
      await screen.findByText('模型返回的回复');
      const followup = '我有房贷，没有存款，先想想。';
      fireEvent.change(screen.getByRole('textbox', { name: '对话内容' }), {
        target: { value: followup },
      });
      await waitFor(() =>
        expect((screen.getByText('发送') as HTMLButtonElement).disabled).toBe(false),
      );
      fireEvent.click(screen.getByText('发送'));
      await waitFor(async () => expect(screen.getAllByText('模型返回的回复')).toHaveLength(2));
      const requests = vi
        .mocked(fetch)
        .mock.calls.filter(([url]) => String(url).endsWith('/avatar/chat'))
        .map(([, init]) => JSON.parse(init!.body as string));
      expect(requests).toHaveLength(2);
      expect(requests[1].messages).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ role: 'user', content: question }),
          expect.objectContaining({ role: 'assistant', content: '模型返回的回复' }),
          expect.objectContaining({ role: 'user', content: followup }),
        ]),
      );

      expect((await readAvatarOntology()).objects).toHaveLength(0);
    },
  );

  it('uses compact mobile header label', async () => {
    await set(DiaryStorageKeys.entries, []);
    await render(
      <AvatarChatPage
        pastEntries={[]}
        mobileShell
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        showToast={vi.fn()}
      />,
    );

    expect(screen.getByText('对话')).toBeTruthy();
    expect(screen.queryByText('帮我记一笔')).toBeNull();
  });

  it('keeps direct input without the invitation or three conversation prompts', async () => {
    await set(DiaryStorageKeys.entries, [entry()]);
    await render(
      <AvatarChatPage
        pastEntries={[entry()]}
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        showToast={vi.fn()}
        launchContext={{ mode: 'general', source: 'global' }}
      />,
    );

    expect(screen.queryByText('一起想清楚')).toBeNull();
    expect(screen.queryByRole('region', { name: '开聊方向' })).toBeNull();
    for (const prompt of ['回看我的惯性', '想清眼前的选择', '让今天靠近我的愿景']) {
      expect(screen.queryByText(prompt)).toBeNull();
    }
    fireEvent.change(screen.getByRole('textbox', { name: '对话内容' }), {
      target: { value: '我想聊聊今天' },
    });
    expect(screen.getByRole('textbox', { name: '对话内容' })).toHaveProperty(
      'value',
      '我想聊聊今天',
    );
  });

  it('restores general chat and sends saved turns with the next question', async () => {
    await createAvatarSessionWriter()({
      id: 'avatar-session-old',
      mode: 'general',
      context: { mode: 'general', source: 'global' },
      messages: [
        {
          id: 'msg-old',
          aiPrivacyToken: aiPrivacyToken([entry()]),
          role: 'user',
          type: 'text',
          content: '这是一段旧聊天',
          created_at: '2026-07-09T10:30:00.000Z',
        },
      ],
      references: [],
      createdAt: Date.now() - 1000,
      updatedAt: Date.now() - 1000,
    });

    await set(DiaryStorageKeys.entries, [entry()]);
    await render(
      <AvatarChatPage
        pastEntries={[entry()]}
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        showToast={vi.fn()}
        launchContext={{ mode: 'general', source: 'global' }}
      />,
    );

    expect(screen.getByText('这是一段旧聊天')).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: '对话内容' }), {
      target: { value: '我们刚才聊了什么？' },
    });
    fireEvent.click(screen.getByText('发送'));
    await screen.findByText('模型返回的回复');
    const body = JSON.parse(vi.mocked(fetch).mock.calls[0][1]!.body as string);
    expect(body.messages.map((m: { content: string }) => m.content)).toEqual([
      '这是一段旧聊天',
      '我们刚才聊了什么？',
    ]);
    expect(screen.queryByText('一起想清楚')).toBeNull();
    expect(screen.queryByRole('region', { name: '开聊方向' })).toBeNull();
  });

  it('renders a long restored conversation in windows without losing earlier messages', async () => {
    await createAvatarSessionWriter()({
      id: 'avatar-session-long',
      mode: 'general',
      context: { mode: 'general', source: 'global' },
      messages: Array.from({ length: 65 }, (_, index) => ({
        id: `message-${index}`,
        role: index % 2 ? ('assistant' as const) : ('user' as const),
        type: 'text' as const,
        content: `长对话第 ${index + 1} 条`,
        created_at: '2026-07-09T10:30:00.000Z',
      })),
      references: [],
      createdAt: Date.now() - 1000,
      updatedAt: Date.now() - 1000,
    });
    await set(DiaryStorageKeys.entries, []);
    await render(
      <AvatarChatPage
        pastEntries={[]}
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        showToast={vi.fn()}
        launchContext={{ mode: 'general', source: 'global' }}
      />,
    );
    expect(screen.queryByText('长对话第 1 条')).toBeNull();
    expect(screen.getByText('长对话第 65 条')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '查看更早消息 (5)' }));
    expect(screen.getByText('长对话第 1 条')).toBeTruthy();
  });

  it('does not expose standalone avatar appearance customization', async () => {
    await set(DiaryStorageKeys.entries, []);
    await render(
      <AvatarChatPage
        pastEntries={[]}
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        showToast={vi.fn()}
        launchContext={{ mode: 'general', source: 'global' }}
      />,
    );

    expect(screen.queryByRole('button', { name: '定制分身形象' })).toBeNull();
    expect(screen.queryByText('定制形象')).toBeNull();
    expect(screen.queryByLabelText('怎么称呼它')).toBeNull();
    expect(localStorage.getItem('vector:avatar:appearance:v1')).toBeNull();
  });

  it('answers a greeting in general companion mode with a natural avatar reply', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue({ ok: true, json: async () => ({ reply: '你好，今天过得怎么样？' }) }),
    );
    await set(DiaryStorageKeys.entries, [entry()]);
    await render(
      <AvatarChatPage
        pastEntries={[entry()]}
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        showToast={vi.fn()}
        launchContext={{ mode: 'general', source: 'global' }}
      />,
    );

    fireEvent.change(screen.getByRole('textbox', { name: '对话内容' }), {
      target: { value: '你好' },
    });
    fireEvent.click(screen.getByText('发送'));

    expect(await screen.findByText('你好，今天过得怎么样？')).toBeTruthy();
    expect(screen.queryByText('本次依据与推断边界')).toBeNull();
    expect(fetch).toHaveBeenCalledWith(
      '/api/v1/avatar/chat',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(screen.queryByText(/不急着往旧记录上套/)).toBeNull();
    expect(screen.queryByText(/已识别/)).toBeNull();
  });

  it('keeps responding in companion mode when no saved memory answers the question', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ reply: '想省事可以吃一碗热汤面，加个鸡蛋和青菜。' }),
      }),
    );
    await set(DiaryStorageKeys.entries, [entry()]);
    await render(
      <AvatarChatPage
        pastEntries={[entry()]}
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        showToast={vi.fn()}
        launchContext={{ mode: 'general', source: 'global' }}
      />,
    );

    fireEvent.change(screen.getByRole('textbox', { name: '对话内容' }), {
      target: { value: '我不知道今天晚上吃什么' },
    });
    fireEvent.click(screen.getByText('发送'));

    expect(await screen.findByText('想省事可以吃一碗热汤面，加个鸡蛋和青菜。')).toBeTruthy();
    expect(screen.queryByText(/不急着往旧记录上套/)).toBeNull();
  });

  it('treats direct negative feedback toward the avatar as relationship calibration, not missing context', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ reply: '刚才我没听懂你的意思，抱歉。我会先听你说。' }),
      }),
    );
    await set(DiaryStorageKeys.entries, [entry()]);
    await render(
      <AvatarChatPage
        pastEntries={[entry()]}
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        showToast={vi.fn()}
        launchContext={{ mode: 'general', source: 'global' }}
      />,
    );

    fireEvent.change(screen.getByRole('textbox', { name: '对话内容' }), {
      target: { value: '我讨厌你' },
    });
    fireEvent.click(screen.getByText('发送'));

    expect(await screen.findByText('刚才我没听懂你的意思，抱歉。我会先听你说。')).toBeTruthy();
    expect(screen.queryByText(/这里没有足够信息/)).toBeNull();
  });

  it('keeps model chat available without the removed mode switch', async () => {
    await set(DiaryStorageKeys.entries, [entry()]);
    await render(
      <AvatarChatPage
        pastEntries={[entry()]}
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        showToast={vi.fn()}
        launchContext={{ mode: 'general', source: 'global' }}
      />,
    );

    expect(screen.getByRole('button', { name: '设置' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '陪聊' })).toBeNull();
    expect(screen.queryByRole('button', { name: '工具' })).toBeNull();

    fireEvent.change(screen.getByRole('textbox', { name: '对话内容' }), {
      target: { value: '帮我找客户相关记录' },
    });
    fireEvent.click(screen.getByText('发送'));

    expect(await screen.findByText('模型返回的回复')).toBeTruthy();
    expect(screen.queryByText(/我找到 1 条比较相关的记录/)).toBeNull();
  });

  it('shows searchable results and edits or forgets memories without exposing tag management', async () => {
    await set(
      AVATAR_ONTOLOGY_KEY,
      evidenceGraph(
        [
          cognition({
            id: 'memory-ui-tag-1',
            lineageId: 'memory-ui-tag-1',
            domain: 'about_me',
            evidenceGate: {
              requiresMultiSourceGate: false,
              independentExperienceCount: 1,
              distinctUserMessageCount: 0,
              distinctDateCount: 1,
              distinctSessionCount: 0,
              isReadyForConfirmation: true,
            },
            category: 'values_motivation',
            statement: '用户正在优化分身记忆标签系统',
          }),
          cognition({
            id: 'memory-ui-tag-2',
            lineageId: 'memory-ui-tag-2',
            domain: 'about_me',
            evidenceGate: {
              requiresMultiSourceGate: false,
              independentExperienceCount: 1,
              distinctUserMessageCount: 0,
              distinctDateCount: 1,
              distinctSessionCount: 0,
              isReadyForConfirmation: true,
            },
            category: 'foundation_situation',
            statement: '用户把职业发展作为一个长期线索',
          }),
        ],
        [entry()],
      ),
    );
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: async () => ({
        candidate: {
          statement: '职业发展中我更看重自主性',
          kind: 'profile',
          sourceIndexes: [0],
          evidences: ['职业发展中我更看重自主性'],
        },
      }),
    } as Response);

    await set(DiaryStorageKeys.entries, [entry()]);
    await render(
      <AvatarChatPage
        pastEntries={[entry()]}
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        showToast={vi.fn()}
        launchContext={{ mode: 'general', source: 'global' }}
      />,
    );

    fireEvent.click(screen.getByRole('tab', { name: '理解' }));
    expect(screen.queryByText('管理标签')).toBeNull();
    expect(screen.queryByText('工具与记录')).toBeNull();
    if (!screen.queryByRole('searchbox'))
      fireEvent.click(screen.getByRole('button', { name: '搜索记忆' }));
    fireEvent.change(screen.getByRole('searchbox', { name: '搜索记忆' }), {
      target: { value: '职业发展' },
    });
    expect(screen.queryByText('用户正在优化分身记忆标签系统')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^我把职业发展作为一个长期线索/ }));
    fireEvent.click(screen.getByRole('button', { name: '调整表述' }));
    fireEvent.change(screen.getByRole('textbox', { name: '记忆内容' }), {
      target: { value: '职业发展中我更看重自主性' },
    });
    fireEvent.click(screen.getByRole('button', { name: '保存修改' }));
    fireEvent.click(await screen.findByRole('button', { name: '确认更新' }));
    await waitFor(async () =>
      expect(
        (await readAvatarOntology()).objects.some(
          (memory) => memory.statement === '职业发展中我更看重自主性',
        ),
      ).toBe(true),
    );
    const revisedMemory = (await readAvatarOntology()).objects.find(
      (memory) => memory.statement === '职业发展中我更看重自主性',
    );
    expect(revisedMemory?.status).toBe('confirmed');
    expect((await readAvatarOntology()).edges).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'SUPERSEDES',
          fromId: revisedMemory?.id,
          toId: 'memory-ui-tag-2',
        }),
      ]),
    );
    expect(
      (await readAvatarOntology()).objects.find((memory) => memory.id === 'memory-ui-tag-2')
        ?.status,
    ).toBe('superseded');
    fireEvent.click(screen.getByRole('tab', { name: '理解' }));
    if (!screen.queryByRole('searchbox'))
      fireEvent.click(screen.getByRole('button', { name: '搜索记忆' }));
    fireEvent.change(screen.getByRole('searchbox', { name: '搜索记忆' }), {
      target: { value: '职业发展' },
    });
    fireEvent.click(await screen.findByRole('button', { name: /^职业发展中我更看重自主性/ }));
    fireEvent.click(screen.getByRole('button', { name: '暂不采用' }));
    expect(
      (await readAvatarOntology()).objects.find((m) => m.id === revisedMemory?.id)?.status,
    ).toBe('confirmed');
    fireEvent.click(screen.getByRole('button', { name: '暂不采用' }));
    await waitFor(async () =>
      expect(
        (await readAvatarOntology()).objects.find((m) => m.id === revisedMemory?.id)?.status,
      ).toBe('rejected'),
    );
    expect(
      (await readAvatarOntology()).objects.find((m) => m.id === 'memory-ui-tag-2')?.status,
    ).toBe('superseded');
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /^职业发展中我更看重自主性/ })).toBeNull(),
    );
  });

  it('lets companion chat produce a summary candidate without auto-saving', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          candidate: {
            statement: '用户喜欢安静的工作环境',
            kind: 'preference',
            sourceIndexes: [0],
            evidences: ['我喜欢安静的工作环境'],
          },
          mood_tags: ['压力'],
          event_tags: ['职业发展'],
          is_sparse: false,
          followup_question: null,
        }),
      }),
    );

    await set(DiaryStorageKeys.entries, [entry()]);
    await render(
      <AvatarChatPage
        pastEntries={[entry()]}
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        showToast={vi.fn()}
        launchContext={{ mode: 'general', source: 'global' }}
      />,
    );

    expect(screen.queryByRole('button', { name: '整理本段记忆' })).toBeNull();
    fireEvent.change(screen.getByRole('textbox', { name: '对话内容' }), {
      target: { value: '我喜欢安静的工作环境' },
    });
    fireEvent.click(screen.getByText('发送'));
    const organizeBtn = await screen.findByRole('button', { name: '整理本段记忆' });
    await waitFor(() => expect((organizeBtn as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(organizeBtn);

    await screen.findByTestId('avatar-pending-dot');
    fireEvent.click(await screen.findByRole('button', { name: '稍后处理' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect((await readAvatarOntology()).objects).toHaveLength(0);

    fireEvent.click(screen.getByRole('tab', { name: '理解' }));
    fireEvent.click(await screen.findByRole('button', { name: /待确认 · 1/ }));
    expect(screen.getByRole('region', { name: '待确认整理建议' }).textContent).toContain(
      '我喜欢安静的工作环境',
    );
    expect(screen.queryByRole('checkbox', { name: '允许 AI 可见' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '让分身记住' }));
    expect(screen.queryByRole('dialog', { name: '是否允许 AI 可见？' })).toBeNull();

    await waitFor(async () =>
      expect((await readAvatarOntology()).objects[0]).toMatchObject({
        statement: '用户喜欢安静的工作环境',
        category: 'preferences_boundaries',
        status: 'confirmed',
        privacy: { aiVisible: true },
      }),
    );
  });

  it.each(['candidate', 'empty', 'error'])(
    'extracts facts only after explicit request: %s',
    async (outcome) => {
      const fetchMock = vi.fn().mockImplementation(async (url: string) => {
        if (!url.includes('/memory/extract'))
          return { ok: true, json: async () => ({ reply: '了解你的偏好。' }) };
        if (outcome === 'error') throw new Error('offline');
        return {
          ok: true,
          json: async () => ({
            candidate:
              outcome === 'empty'
                ? null
                : {
                    statement: '用户喜欢安静的工作环境',
                    kind: 'preference',
                    sourceIndexes: [0],
                    evidences: ['我喜欢安静的工作环境'],
                  },
          }),
        };
      });
      vi.stubGlobal('fetch', fetchMock);
      await set(DiaryStorageKeys.entries, []);
      await render(
        <AvatarChatPage
          pastEntries={[]}
          onBack={vi.fn()}
          onOpenSettings={vi.fn()}
          showToast={vi.fn()}
          launchContext={{ mode: 'general', source: 'global' }}
        />,
      );
      fireEvent.change(screen.getByRole('textbox', { name: '对话内容' }), {
        target: { value: '我喜欢安静的工作环境' },
      });
      fireEvent.click(screen.getByText('发送'));
      const organizeBtn = await screen.findByRole('button', { name: '整理本段记忆' });
      await waitFor(() => expect((organizeBtn as HTMLButtonElement).disabled).toBe(false));
      expect(fetchMock.mock.calls.some(([url]) => url.includes('/memory/extract'))).toBe(false);
      expect(screen.queryByRole('dialog')).toBeNull();
      fireEvent.click(organizeBtn);
      await waitFor(async () =>
        expect(fetchMock.mock.calls.some(([url]) => url.includes('/memory/extract'))).toBe(true),
      );
      expect((await readAvatarOntology()).objects).toHaveLength(0);
      if (outcome === 'candidate') {
        expect(await screen.findByRole('dialog')).toBeTruthy();
        expect(await screen.findByTestId('avatar-pending-dot')).toBeTruthy();
      } else if (outcome === 'empty') {
        expect(await screen.findByText('已整理，暂无新记忆')).toBeTruthy();
        expect(screen.queryByTestId('avatar-pending-dot')).toBeNull();
      } else {
        expect(await screen.findByRole('button', { name: '重试整理' })).toBeTruthy();
      }
      expect((await readAvatarOntology()).objects).toHaveLength(0);
    },
  );

  it('drops an invalid experience candidate from chat instead of opening a past-record path', async () => {
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      if (!url.includes('/memory/extract'))
        return { ok: true, json: async () => ({ reply: '我听到了。' }) };
      return {
        ok: true,
        json: async () => ({
          candidate: {
            statement: '用户去年项目失败并很痛苦',
            kind: 'experience',
            sourceIndexes: [0],
            evidences: ['我喜欢安静的工作环境'],
          },
        }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);
    await set(DiaryStorageKeys.entries, []);
    await render(
      <AvatarChatPage
        pastEntries={[]}
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        showToast={vi.fn()}
        launchContext={{ mode: 'general', source: 'global' }}
      />,
    );

    fireEvent.change(screen.getByRole('textbox', { name: '对话内容' }), {
      target: { value: '去年项目失败让我很痛苦。' },
    });
    fireEvent.click(screen.getByRole('button', { name: '发送' }));
    await screen.findByText('我听到了。');
    const organizeBtn = await screen.findByRole('button', { name: '整理本段记忆' });
    await waitFor(() => expect((organizeBtn as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(organizeBtn);

    await waitFor(async () =>
      expect(fetchMock.mock.calls.some(([url]) => url.includes('/memory/extract'))).toBe(true),
    );
    expect(await screen.findByText('已整理，暂无新记忆')).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: '记住这条关于你的信息？' })).toBeNull();

    expect((await readAvatarOntology()).objects).toHaveLength(0);
  });

  it('keeps the memory library clean without redundant add-memory or sharing buttons', async () => {
    const showToast = vi.fn();
    await set(DiaryStorageKeys.entries, []);
    await render(
      <AvatarChatPage
        pastEntries={[]}
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        showToast={showToast}
        launchContext={{ mode: 'general', source: 'global' }}
      />,
    );
    fireEvent.click(screen.getByRole('tab', { name: '理解' }));
    expect(screen.queryByRole('button', { name: '去对话中添加记忆' })).toBeNull();
    expect(screen.queryByRole('button', { name: '管理共享范围' })).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect((await readAvatarOntology()).objects).toHaveLength(0);
  });

  it('lets the avatar resume a saved draft locally without using the model', async () => {
    const onNavigateModule = vi.fn();

    await set(DiaryStorageKeys.entries, []);
    await render(
      <AvatarChatPage
        pastEntries={[]}
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        onNavigateModule={onNavigateModule}
        showToast={vi.fn()}
        launchContext={{ mode: 'general', source: 'global' }}
      />,
    );

    fireEvent.change(screen.getByRole('textbox', { name: '对话内容' }), {
      target: { value: '恢复我的草稿' },
    });
    fireEvent.click(screen.getByText('发送'));

    expect(screen.getByRole('complementary', { name: '草稿协助' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '前往现在继续记录' }));
    expect(onNavigateModule).toHaveBeenCalledWith('now');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('lets the avatar open backup and recovery actions locally', async () => {
    await set(DiaryStorageKeys.entries, []);
    await render(
      <AvatarChatPage
        pastEntries={[]}
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        showToast={vi.fn()}
        launchContext={{ mode: 'general', source: 'global' }}
      />,
    );

    fireEvent.change(screen.getByRole('textbox', { name: '对话内容' }), {
      target: { value: '帮我备份资料' },
    });
    fireEvent.click(screen.getByText('发送'));

    expect(screen.getByText(/只有启用密码保护后，导出的文件才会加密/)).toBeTruthy();
    expect(screen.queryByRole('complementary', { name: '备份与恢复' })).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('lets the avatar explain data protection locally without exposing credentials', async () => {
    await set(DiaryStorageKeys.entries, []);
    await render(
      <AvatarChatPage
        pastEntries={[]}
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        showToast={vi.fn()}
        launchContext={{ mode: 'general', source: 'global' }}
      />,
    );

    fireEvent.change(screen.getByRole('textbox', { name: '对话内容' }), {
      target: { value: '我的数据是否加密？' },
    });
    fireEvent.click(screen.getByText('发送'));

    expect(screen.getByRole('complementary', { name: '数据保护状态' })).toBeTruthy();
    expect(
      screen.getByText('我可以检查这台设备的资料库保护状态。你的密令不会出现在对话中。'),
    ).toBeTruthy();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('does not auto-record from the general avatar even when the user says record', async () => {
    await set(DiaryStorageKeys.entries, [entry()]);
    await render(
      <AvatarChatPage
        pastEntries={[entry()]}
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        showToast={vi.fn()}
        launchContext={{ mode: 'general', source: 'global' }}
      />,
    );

    fireEvent.change(screen.getByRole('textbox', { name: '对话内容' }), {
      target: { value: '请帮我记录今天客户方案被否定，我有点压力' },
    });
    fireEvent.click(screen.getByText('发送'));

    expect(screen.queryByText('发送记录')).toBeNull();
  });

  it('does not trigger an unannounced memory extraction request when naming the avatar', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ reply: '好的，你可以叫我小矢。' }),
    });
    vi.stubGlobal('fetch', fetchMock);
    await set(DiaryStorageKeys.entries, [entry()]);
    await render(
      <AvatarChatPage
        pastEntries={[entry()]}
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        showToast={vi.fn()}
        launchContext={{ mode: 'general', source: 'global' }}
      />,
    );
    fireEvent.change(screen.getByRole('textbox', { name: '对话内容' }), {
      target: { value: '以后我叫你小矢' },
    });
    fireEvent.click(screen.getByText('发送'));
    await screen.findByText('好的，你可以叫我小矢。');
    const urls = fetchMock.mock.calls.map(([url]) => String(url));
    expect(urls).toEqual(['/api/v1/avatar/chat']);
    expect(urls).not.toContain('/api/v1/avatar/memory/extract');
  });

  it('hides the missing-model notice when a hosted server model is available and separates local vs AI counts when unconfigured', async () => {
    const onRetryModelCheck = vi.fn();
    const view = await render(
      <AvatarChatPage
        pastEntries={[{ ...entry(), aiVisibility: 'private' }]}
        hostedModelStatus="available"
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        showToast={vi.fn()}
        launchContext={{ mode: 'general', source: 'global' }}
      />,
    );
    expect(screen.queryByText(/本机尚未连接模型/)).toBeNull();

    view.rerender(
      <AvatarChatPage
        pastEntries={[{ ...entry(), aiVisibility: 'private' }]}
        hostedModelStatus="unreachable"
        onRetryModelCheck={onRetryModelCheck}
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        showToast={vi.fn()}
        launchContext={{ mode: 'general', source: 'global' }}
      />,
    );
    expect(screen.queryByText(/可查看的本地记录/)).toBeNull();
    expect(screen.getByText('如何查找本机记录？').tagName).toBe('SUMMARY');
    expect(screen.queryByRole('button', { name: '我最近记录了什么？' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '重试连接检查' }));
    expect(onRetryModelCheck).toHaveBeenCalledTimes(1);
  });

  it('offers sending only the latest question when an excluded source was used in a prior reply', async () => {
    const allowedEntry = {
      ...entry(),
      id: 'e-secret',
      createdAt: Date.now() - 86400_000,
      content: '客户方案被否定 UNIQUE_MARKER_X',
    };
    await set(DiaryStorageKeys.entries, [allowedEntry]);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ reply: '上轮提到 UNIQUE_MARKER_X' }),
      })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ reply: '已仅按当前问题回答' }) });
    vi.stubGlobal('fetch', fetchMock);
    await render(
      <AvatarChatPage
        pastEntries={[allowedEntry]}
        hostedModelStatus="available"
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        showToast={vi.fn()}
        launchContext={{ mode: 'general', source: 'global' }}
      />,
    );

    fireEvent.change(screen.getByRole('textbox', { name: '对话内容' }), {
      target: { value: '以前客户方案被否定的经历怎么看' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^发送$/ }));
    await screen.findByText('上轮提到 UNIQUE_MARKER_X');
    await waitFor(() => expect(screen.queryByText('分身正在回复…')).toBeNull());

    // Keep empty reference capsule hidden until a draft matches sources.
    expect(screen.queryByText(/参考 ·/)).toBeNull();
    fireEvent.change(screen.getByRole('textbox', { name: '对话内容' }), {
      target: { value: '重新分析以前客户方案被否定的经历' },
    });
    fireEvent.click(screen.getByText(/参考 ·/));
    const sourceCheckbox = await screen.findByRole('checkbox', { name: /UNIQUE_MARKER_X/ });
    fireEvent.click(sourceCheckbox);
    const latestOnlyCheckbox = await screen.findByRole('checkbox', { name: '仅发送本次问题' });
    fireEvent.click(latestOnlyCheckbox);
    fireEvent.click(screen.getByRole('button', { name: '确认资料并发送' }));
    await screen.findByText('已仅按当前问题回答');

    const secondPayload = JSON.parse(String(fetchMock.mock.calls[1][1].body));
    expect(secondPayload.messages).toEqual([
      { role: 'user', content: '重新分析以前客户方案被否定的经历' },
    ]);
    expect(JSON.stringify(secondPayload)).not.toContain('UNIQUE_MARKER_X');
  });
});
