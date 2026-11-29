import {
  initializeAvatarOntology,
  readAvatarOntology,
} from '../../../services/avatarOntologyStore';
import { createAvatarSessionWriter } from '../../../services/avatarOntologySessions';
import { useAppStore } from '../../../stores/appStore';
import { clear, set } from 'idb-keyval';
import { DiaryStorageKeys } from '../../../services/diaryStorage';
import { aiPrivacyToken } from '../../../services/aiPrivacy';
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
import type { NowDraft, RecordPreviewPayload } from '../../now/types/now';
import { cognition, evidenceGraph } from '../../../tests/fixtures/avatarOntology';
import { AVATAR_ONTOLOGY_KEY } from '../../../services/avatarOntologyKey';

async function render(ui: Parameters<typeof renderRaw>[0]) {
  const result = renderRaw(ui);
  await screen.findByRole('textbox', { name: '对话内容' });
  return result;
}

const draft = (): NowDraft => ({
  text: '',
  materials: [],
  mood_tags: [],
  event_tags: [],
  record_time: '2026-07-09T10:30:00.000Z',
  display_time: '2026年7月9日10点30分',
  updated_at: '2026-07-09T10:30:00.000Z',
});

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
  it('shows local model settings without an error dialog when no key is configured', async () => {
    const onRouteChange = vi.fn();
    await render(<AvatarChatPage draft={draft()} setDraft={vi.fn()} pastEntries={[]} sending={false} onBack={vi.fn()} onRouteChange={onRouteChange} onSend={vi.fn()} showToast={vi.fn()} launchContext={{ mode: 'general', source: 'global' }} />);
    expect(screen.getByText(/本机尚未连接模型/)).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '分身模型设置' }));
    expect(onRouteChange).toHaveBeenCalledWith('avatar-settings');
  });
  it('keeps semantic model disabled by default and only loads it after opt-in', async () => {
    const semanticSearch = vi.spyOn(await import('../../../services/neuralSemanticRecall'), 'searchNeuralRelatedEntryIds').mockResolvedValue([]);
    await set(DiaryStorageKeys.entries, [entry()]);
    await render(<AvatarChatPage draft={draft()} setDraft={vi.fn()} pastEntries={[entry()]} sending={false} onBack={vi.fn()} onRouteChange={vi.fn()} onSend={vi.fn()} showToast={vi.fn()} launchContext={{ mode: 'general', source: 'global' }} />);
    expect(screen.getByText(/首次需下载约 37 MB/)).toBeTruthy();
    expect(semanticSearch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('checkbox', { name: /启用本地语义检索/ }));
    fireEvent.change(screen.getByRole('textbox', { name: '对话内容' }), { target: { value: '去年那段工作经历有什么变化？' } });
    fireEvent.click(screen.getByRole('button', { name: /^发送$/ }));
    await waitFor(() => expect(semanticSearch).toHaveBeenCalled());
    expect(semanticSearch).toHaveBeenCalledWith(expect.objectContaining({ content: expect.any(String) }), expect.any(Array), 3, expect.any(AbortSignal));
    semanticSearch.mockRestore();
  });

  it('shows a keyword fallback when optional semantic recall fails', async () => {
    const semanticSearch = vi.spyOn(await import('../../../services/neuralSemanticRecall'), 'searchNeuralRelatedEntryIds').mockRejectedValue(new Error('model failed'));
    await set(DiaryStorageKeys.entries, [entry()]);
    await render(<AvatarChatPage draft={draft()} setDraft={vi.fn()} pastEntries={[entry()]} sending={false} onBack={vi.fn()} onRouteChange={vi.fn()} onSend={vi.fn()} showToast={vi.fn()} launchContext={{ mode: 'general', source: 'global' }} />);
    fireEvent.click(screen.getByRole('checkbox', { name: /启用本地语义检索/ }));
    fireEvent.change(screen.getByRole('textbox', { name: '对话内容' }), { target: { value: '去年那段工作经历有什么变化？' } });
    fireEvent.click(screen.getByRole('button', { name: /^发送$/ }));
    expect(await screen.findByText('语义检索暂不可用，已改用关键词检索。')).toBeTruthy();
    await waitFor(() => expect(fetch).toHaveBeenCalledWith('/api/v1/avatar/chat', expect.anything()));
    semanticSearch.mockRestore();
  });

  it('falls back after 15 seconds even if local storage never resolves', async () => {
    const semanticSearch = vi.spyOn(await import('../../../services/neuralSemanticRecall'), 'searchNeuralRelatedEntryIds').mockImplementation(() => new Promise(() => {}));
    await set(DiaryStorageKeys.entries, [entry()]);
    await render(<AvatarChatPage draft={draft()} setDraft={vi.fn()} pastEntries={[entry()]} sending={false} onBack={vi.fn()} onRouteChange={vi.fn()} onSend={vi.fn()} showToast={vi.fn()} launchContext={{ mode: 'general', source: 'global' }} />);
    fireEvent.click(screen.getByRole('checkbox', { name: /启用本地语义检索/ }));
    fireEvent.change(screen.getByRole('textbox', { name: '对话内容' }), { target: { value: '去年那段工作经历有什么变化？' } });
    fireEvent.click(screen.getByRole('button', { name: /^发送$/ }));
    expect(await screen.findByText('语义检索暂不可用，已改用关键词检索。', {}, { timeout: 17000 })).toBeTruthy();
    await waitFor(() => expect(fetch).toHaveBeenCalledWith('/api/v1/avatar/chat', expect.anything()));
    semanticSearch.mockRestore();
  }, 20000);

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
        draft={draft()}
        setDraft={vi.fn()}
        pastEntries={[]}
        sending={false}
        onBack={vi.fn()}
        onRouteChange={vi.fn()}
        onSend={vi.fn()}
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
        draft={draft()}
        setDraft={vi.fn()}
        pastEntries={[{ ...entry(), content: '我很痛苦' }]}
        sending={false}
        onBack={vi.fn()}
        onRouteChange={vi.fn()}
        onSend={vi.fn()}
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
        draft={draft()}
        setDraft={vi.fn()}
        pastEntries={[entry()]}
        sending={false}
        onBack={vi.fn()}
        onRouteChange={vi.fn()}
        onSend={vi.fn<(preview: RecordPreviewPayload, sessionId: string) => Promise<boolean>>()}
        showToast={vi.fn()}
      />,
    );

    expect(screen.getByText('说一件事。完成后生成记录。')).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText('输入想记录的内容'), {
      target: { value: '今天客户方案被否定，我不开心' },
    });
    fireEvent.click(screen.getByText('发送'));

    expect(screen.getAllByText('今天客户方案被否定，我不开心').length).toBeGreaterThan(0);
    expect(screen.getByText(/已识别：.*感受：难过/)).toBeTruthy();
    expect(screen.getByText(/找到过去：/)).toBeTruthy();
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
        draft={draft()}
        setDraft={vi.fn()}
        pastEntries={[]}
        sending={false}
        onBack={vi.fn()}
        onRouteChange={vi.fn()}
        onSend={vi.fn()}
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
        draft={draft()}
        setDraft={vi.fn()}
        pastEntries={[]}
        sending={false}
        onBack={vi.fn()}
        onRouteChange={vi.fn()}
        onSend={vi.fn()}
        showToast={vi.fn()}
        launchContext={{ mode: 'general', source: 'global' }}
      />,
    );
    fireEvent.change(screen.getByRole('textbox', { name: '对话内容' }), {
      target: { value: '昨天会议让我很困扰，请解释一下' },
    });
    fireEvent.click(screen.getByText('发送'));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalled(),
    );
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
      const onSend = vi.fn();
      await set(DiaryStorageKeys.entries, withHistory ? [entry()] : []);
      await render(
        <AvatarChatPage
          draft={draft()}
          setDraft={vi.fn()}
          pastEntries={withHistory ? [entry()] : []}
          sending={false}
          onBack={vi.fn()}
          onRouteChange={vi.fn()}
          onSend={onSend}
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
      expect(onSend).not.toHaveBeenCalled();
      expect((await readAvatarOntology()).objects).toHaveLength(0);
    },
  );

  it('uses compact mobile header label', async () => {
    await set(DiaryStorageKeys.entries, []);
    await render(
      <AvatarChatPage
        draft={draft()}
        setDraft={vi.fn()}
        pastEntries={[]}
        sending={false}
        mobileShell
        onBack={vi.fn()}
        onRouteChange={vi.fn()}
        onSend={vi.fn<(preview: RecordPreviewPayload, sessionId: string) => Promise<boolean>>()}
        showToast={vi.fn()}
      />,
    );

    expect(screen.getAllByText('帮我记一笔').length).toBeGreaterThan(0);
    expect(screen.getByText('协助')).toBeTruthy();
  });

  it('keeps direct input without the invitation or three conversation prompts', async () => {
    await set(DiaryStorageKeys.entries, [entry()]);
    await render(
      <AvatarChatPage
        draft={draft()}
        setDraft={vi.fn()}
        pastEntries={[entry()]}
        sending={false}
        onBack={vi.fn()}
        onRouteChange={vi.fn()}
        onSend={vi.fn<(preview: RecordPreviewPayload, sessionId: string) => Promise<boolean>>()}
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
        draft={draft()}
        setDraft={vi.fn()}
        pastEntries={[entry()]}
        sending={false}
        onBack={vi.fn()}
        onRouteChange={vi.fn()}
        onSend={vi.fn<(preview: RecordPreviewPayload, sessionId: string) => Promise<boolean>>()}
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
        draft={draft()}
        setDraft={vi.fn()}
        pastEntries={[]}
        sending={false}
        onBack={vi.fn()}
        onRouteChange={vi.fn()}
        onSend={vi.fn()}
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
        draft={draft()}
        setDraft={vi.fn()}
        pastEntries={[]}
        sending={false}
        onBack={vi.fn()}
        onRouteChange={vi.fn()}
        onSend={vi.fn<(preview: RecordPreviewPayload, sessionId: string) => Promise<boolean>>()}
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
        draft={draft()}
        setDraft={vi.fn()}
        pastEntries={[entry()]}
        sending={false}
        onBack={vi.fn()}
        onRouteChange={vi.fn()}
        onSend={vi.fn<(preview: RecordPreviewPayload, sessionId: string) => Promise<boolean>>()}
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
        draft={draft()}
        setDraft={vi.fn()}
        pastEntries={[entry()]}
        sending={false}
        onBack={vi.fn()}
        onRouteChange={vi.fn()}
        onSend={vi.fn<(preview: RecordPreviewPayload, sessionId: string) => Promise<boolean>>()}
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
        draft={draft()}
        setDraft={vi.fn()}
        pastEntries={[entry()]}
        sending={false}
        onBack={vi.fn()}
        onRouteChange={vi.fn()}
        onSend={vi.fn<(preview: RecordPreviewPayload, sessionId: string) => Promise<boolean>>()}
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
        draft={draft()}
        setDraft={vi.fn()}
        pastEntries={[entry()]}
        sending={false}
        onBack={vi.fn()}
        onRouteChange={vi.fn()}
        onSend={vi.fn<(preview: RecordPreviewPayload, sessionId: string) => Promise<boolean>>()}
        showToast={vi.fn()}
        launchContext={{ mode: 'general', source: 'global' }}
      />,
    );

    expect(screen.getByRole('tab', { name: '设置与备份' })).toBeTruthy();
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
        draft={draft()}
        setDraft={vi.fn()}
        pastEntries={[entry()]}
        sending={false}
        onBack={vi.fn()}
        onRouteChange={vi.fn()}
        onSend={vi.fn<(preview: RecordPreviewPayload, sessionId: string) => Promise<boolean>>()}
        showToast={vi.fn()}
        launchContext={{ mode: 'general', source: 'global' }}
      />,
    );

    fireEvent.click(screen.getByRole('tab', { name: '记忆档案' }));
    expect(screen.queryByText('管理标签')).toBeNull();
    expect(screen.queryByText('工具与记录')).toBeNull();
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
    fireEvent.click(screen.getByRole('button', { name: /^仅自己可见/ }));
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
    fireEvent.click(screen.getByRole('tab', { name: '记忆档案' }));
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
    const onSend = vi
      .fn<(preview: RecordPreviewPayload, sessionId: string) => Promise<boolean>>()
      .mockResolvedValue(true);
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
        draft={draft()}
        setDraft={vi.fn()}
        pastEntries={[entry()]}
        sending={false}
        onBack={vi.fn()}
        onRouteChange={vi.fn()}
        onSend={onSend}
        showToast={vi.fn()}
        launchContext={{ mode: 'general', source: 'global' }}
      />,
    );

    fireEvent.change(screen.getByRole('textbox', { name: '对话内容' }), {
      target: { value: '我喜欢安静的工作环境' },
    });
    fireEvent.click(screen.getByText('发送'));
    await waitFor(async () =>
      expect((screen.getByRole('button', { name: '提炼记忆' }) as HTMLButtonElement).disabled).toBe(
        false,
      ),
    );
    fireEvent.click(screen.getByText('提炼记忆'));

    expect(await screen.findByRole('dialog', { name: '记住这条关于你的信息？' })).toBeTruthy();
    expect(onSend).not.toHaveBeenCalled();
    expect((await readAvatarOntology()).objects).toHaveLength(0);
    expect((screen.getByRole('textbox', { name: '提炼的信息' }) as HTMLTextAreaElement).value).toBe(
      '用户喜欢安静的工作环境',
    );
    fireEvent.click(screen.getByRole('button', { name: '确认记住' }));
    fireEvent.click(screen.getByRole('button', { name: /^仅自己可见/ }));
    expect(onSend).not.toHaveBeenCalled();
    await waitFor(async () =>
      expect((await readAvatarOntology()).objects[0]).toMatchObject({
        statement: '用户喜欢安静的工作环境',
        category: 'preferences_boundaries',
        status: 'confirmed',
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
          draft={draft()}
          setDraft={vi.fn()}
          pastEntries={[]}
          sending={false}
          onBack={vi.fn()}
          onRouteChange={vi.fn()}
          onSend={vi.fn()}
          showToast={vi.fn()}
          launchContext={{ mode: 'general', source: 'global' }}
        />,
      );
      fireEvent.change(screen.getByRole('textbox', { name: '对话内容' }), {
        target: { value: '我喜欢安静的工作环境' },
      });
      fireEvent.click(screen.getByText('发送'));
      await waitFor(async () =>
        expect(
          (screen.getByRole('button', { name: '提炼记忆' }) as HTMLButtonElement).disabled,
        ).toBe(false),
      );
      expect(fetchMock.mock.calls.some(([url]) => url.includes('/memory/extract'))).toBe(false);
      expect(screen.queryByRole('dialog')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: '提炼记忆' }));
      await waitFor(async () =>
        expect(fetchMock.mock.calls.some(([url]) => url.includes('/memory/extract'))).toBe(true),
      );
      await waitFor(async () =>
        expect(
          (screen.getByRole('button', { name: '提炼记忆' }) as HTMLButtonElement).disabled,
        ).toBe(false),
      );
      expect((await readAvatarOntology()).objects).toHaveLength(0);
      if (outcome === 'candidate') {
        expect(await screen.findByRole('dialog', { name: '记住这条关于你的信息？' })).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: '暂不记住' }));
      } else {
        expect(screen.queryByRole('dialog')).toBeNull();
      }
      expect((await readAvatarOntology()).objects).toHaveLength(0);
    },
  );

  it('drops an invalid experience candidate from chat instead of opening a past-record path', async () => {
    const onSend = vi.fn();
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
        draft={draft()}
        setDraft={vi.fn()}
        pastEntries={[]}
        sending={false}
        onBack={vi.fn()}
        onRouteChange={vi.fn()}
        onSend={onSend}
        showToast={vi.fn()}
        launchContext={{ mode: 'general', source: 'global' }}
      />,
    );

    fireEvent.change(screen.getByRole('textbox', { name: '对话内容' }), {
      target: { value: '去年项目失败让我很痛苦。' },
    });
    fireEvent.click(screen.getByRole('button', { name: '发送' }));
    await screen.findByText('我听到了。');
    await waitFor(() => expect((screen.getByRole('button', { name: '提炼记忆' }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: '提炼记忆' }));

    await waitFor(async () =>
      expect(fetchMock.mock.calls.some(([url]) => url.includes('/memory/extract'))).toBe(true),
    );
    await waitFor(async () =>
      expect((screen.getByRole('button', { name: '提炼记忆' }) as HTMLButtonElement).disabled).toBe(
        false,
      ),
    );
    expect(screen.queryByRole('dialog', { name: '记住这条关于你的信息？' })).toBeNull();
    expect(onSend).not.toHaveBeenCalled();
    expect((await readAvatarOntology()).objects).toHaveLength(0);
  });

  it('routes manual additions through original-user extraction instead of writing unverified facts', async () => {
    const showToast = vi.fn();
    await set(DiaryStorageKeys.entries, []);
    await render(
      <AvatarChatPage
        draft={draft()}
        setDraft={vi.fn()}
        pastEntries={[]}
        sending={false}
        onBack={vi.fn()}
        onRouteChange={vi.fn()}
        onSend={vi.fn()}
        showToast={showToast}
        launchContext={{ mode: 'general', source: 'global' }}
      />,
    );
    fireEvent.click(screen.getByRole('tab', { name: '记忆档案' }));
    fireEvent.click(screen.getByRole('button', { name: '新增记忆' }));
    expect(showToast).toHaveBeenCalledWith('请先在对话中表达要保存的信息，再提炼并确认');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect((await readAvatarOntology()).objects).toHaveLength(0);
  });

  it('lets the avatar resume a saved draft locally without using the model', async () => {
    const onNavigateModule = vi.fn();
    const savedDraft = { ...draft(), text: '客户反馈还没整理完' };
    await set(DiaryStorageKeys.entries, []);
    await render(
      <AvatarChatPage
        draft={savedDraft}
        setDraft={vi.fn()}
        pastEntries={[]}
        sending={false}
        onBack={vi.fn()}
        onRouteChange={vi.fn()}
        onNavigateModule={onNavigateModule}
        onSend={vi.fn()}
        showToast={vi.fn()}
        launchContext={{ mode: 'general', source: 'global' }}
      />,
    );

    fireEvent.change(screen.getByRole('textbox', { name: '对话内容' }), {
      target: { value: '恢复我的草稿' },
    });
    fireEvent.click(screen.getByText('发送'));

    expect(screen.getByRole('complementary', { name: '草稿协助' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '继续这份草稿' }));
    expect(onNavigateModule).toHaveBeenCalledWith('now');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('lets the avatar open backup and recovery actions locally', async () => {
    await set(DiaryStorageKeys.entries, []);
    await render(
      <AvatarChatPage
        draft={draft()}
        setDraft={vi.fn()}
        pastEntries={[]}
        sending={false}
        onBack={vi.fn()}
        onRouteChange={vi.fn()}
        onSend={vi.fn()}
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
        draft={draft()}
        setDraft={vi.fn()}
        pastEntries={[]}
        sending={false}
        onBack={vi.fn()}
        onRouteChange={vi.fn()}
        onSend={vi.fn()}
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
    const onSend = vi
      .fn<(preview: RecordPreviewPayload, sessionId: string) => Promise<boolean>>()
      .mockResolvedValue(true);

    await set(DiaryStorageKeys.entries, [entry()]);
    await render(
      <AvatarChatPage
        draft={draft()}
        setDraft={vi.fn()}
        pastEntries={[entry()]}
        sending={false}
        onBack={vi.fn()}
        onRouteChange={vi.fn()}
        onSend={onSend}
        showToast={vi.fn()}
        launchContext={{ mode: 'general', source: 'global' }}
      />,
    );

    fireEvent.change(screen.getByRole('textbox', { name: '对话内容' }), {
      target: { value: '请帮我记录今天客户方案被否定，我有点压力' },
    });
    fireEvent.click(screen.getByText('发送'));

    expect(onSend).not.toHaveBeenCalled();
    expect(screen.queryByText('发送记录')).toBeNull();
  });
});
