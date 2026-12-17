import { accountLocalStorage } from '../../../services/accountScope';
import type { DiaryEntry } from '../../../types';
import type { AvatarRecallMemory } from '../state/avatarInsightRules';
import type { ChatMessage } from '../../../types/avatarChat';
import type { AvatarMode } from '../types';

export const buildAssistantTextMessage = (
  content: string,
  options: {
    id: string;
    createdAt: string;
    references?: ChatMessage['references'];
    modelAssistance?: ChatMessage['modelAssistance'];
  },
): ChatMessage => ({
  id: options.id,
  role: 'assistant',
  type: 'text',
  content,
  created_at: options.createdAt,
  references: options.references,
  modelAssistance: options.modelAssistance,
});

export const buildUserTextMessage = (
  content: string,
  options: { id: string; createdAt: string },
): ChatMessage => ({
  id: options.id,
  role: 'user',
  type: 'text',
  content,
  created_at: options.createdAt,
});

export const getAvatarIntroMessages = (args: {
  isFirstVisit: boolean;
  createdAt: string;
  createId: () => string;
  mode?: AvatarMode;
  language?: 'zh' | 'en';
}) => {
  const t = (zh: string, en: string) => (args.language === 'en' ? en : zh);
  if (args.mode === 'review') {
    return [
      buildAssistantTextMessage(t('回顾一下实际发生了什么。', 'What actually happened?'), {
        id: args.createId(),
        createdAt: args.createdAt,
      }),
    ];
  }
  return [
    buildAssistantTextMessage(
      args.isFirstVisit
        ? t('我是 VECTOR。说一件事就好。', 'I am VECTOR. Start with one thing.')
        : t('我在。继续说。', 'I am here. Go on.'),
      { id: args.createId(), createdAt: args.createdAt },
    ),
  ];
};

const avatarIntroKey = 'avatar_chat_intro_shown';

export const readAndMarkAvatarIntroFirstVisit = (storage: Storage = accountLocalStorage) => {
  const isFirstVisit = storage.getItem(avatarIntroKey) !== 'true';
  storage.setItem(avatarIntroKey, 'true');
  return isFirstVisit;
};

export const entryToRecallMemory = (entry: DiaryEntry): AvatarRecallMemory => ({
  id: `avatar-entry-${entry.id}`,
  sourceEntryId: entry.id,
  title: entry.title,
  excerpt: entry.content.replace(/\s+/g, ' ').trim().slice(0, 120),
  tags: entry.tags ?? [],
  score: 1,
  createdAt: entry.createdAt,
  reason: '你正在整理的原始记录',
});
