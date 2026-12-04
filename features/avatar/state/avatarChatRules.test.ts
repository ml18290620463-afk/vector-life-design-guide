import { afterEach, describe, expect, it } from 'vitest';
import {
  buildAssistantTextMessage,
  buildUserTextMessage,
  getAvatarIntroMessages,
  readAndMarkAvatarIntroFirstVisit,
} from './avatarChatRules';

describe('avatarChatRules', () => {
  afterEach(() => {
    localStorage.clear();
  });

  it('builds compact intro messages for first avatar visit', () => {
    let index = 0;
    const messages = getAvatarIntroMessages({
      isFirstVisit: true,
      createdAt: '2026-07-09T10:30:00.000Z',
      createId: () => `msg-${(index += 1)}`,
    });

    expect(messages).toHaveLength(1);
    expect(messages[0]).toEqual(
      expect.objectContaining({ id: 'msg-1', role: 'assistant', type: 'text' }),
    );
    expect(messages[0].content).toContain('说一件事');
  });

  it('builds compact intro after the first avatar visit', () => {
    const messages = getAvatarIntroMessages({
      isFirstVisit: false,
      createdAt: '2026-07-09T10:30:00.000Z',
      createId: () => 'msg-1',
    });

    expect(messages).toHaveLength(1);
    expect(messages[0].content).toContain('继续说');
  });

  it('introduces the standalone avatar as a second perspective instead of a recorder', () => {
    const messages = getAvatarIntroMessages({
      isFirstVisit: true,
      createdAt: '2026-07-09T10:30:00.000Z',
      createId: () => 'msg-general',
      mode: 'general',
    });

    expect(messages).toHaveLength(1);
    expect(messages[0].content).toContain('我是 VECTOR');
    expect(messages[0].content).not.toContain('帮你记录');
  });

  it('frames action review around actual outcomes', () => {
    const messages = getAvatarIntroMessages({
      isFirstVisit: false,
      createdAt: '2026-07-09T10:30:00.000Z',
      createId: () => 'msg-review',
      mode: 'review',
    });

    expect(messages).toHaveLength(1);
    expect(messages[0].content).toContain('实际发生');
  });

  it('reads and marks avatar intro state in storage', () => {
    expect(readAndMarkAvatarIntroFirstVisit()).toBe(true);
    expect(localStorage.getItem('avatar_chat_intro_shown')).toBe('true');
    expect(readAndMarkAvatarIntroFirstVisit()).toBe(false);
  });

  it('builds user and assistant messages consistently', () => {
    const createdAt = '2026-07-09T10:30:00.000Z';
    expect(buildUserTextMessage('我不开心', { id: 'user-1', createdAt })).toEqual({
      id: 'user-1',
      role: 'user',
      type: 'text',
      content: '我不开心',
      created_at: createdAt,
    });
    expect(buildAssistantTextMessage('我听到了', { id: 'assistant-1', createdAt })).toEqual({
      id: 'assistant-1',
      role: 'assistant',
      type: 'text',
      content: '我听到了',
      created_at: createdAt,
    });
  });
});
