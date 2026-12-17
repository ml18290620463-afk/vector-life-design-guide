import React from 'react';
import { ChevronRight } from 'lucide-react';
import { AIVisibleIcon, PrivateVisibilityIcon } from '../../../components/PrivateVisibilityIcon';
import { selfMemoryVoice } from '../../../services/avatarMemoryVoice';
import type { CognitiveObject } from '../types';

export function AvatarPortraitFeed({
  stagedMemories,
  portraitMemories,
  observingCandidates,
  showPortrait,
  t,
  onSelect,
  onDiscussMemory,
}: {
  stagedMemories: CognitiveObject[];
  portraitMemories: CognitiveObject[];
  observingCandidates: CognitiveObject[];
  showPortrait: boolean;
  t: (zh: string, en?: string) => string;
  onSelect: (memory: CognitiveObject) => void;
  onDiscussMemory?: (memory: CognitiveObject) => void;
}) {
  return (
    <>
      {showPortrait && stagedMemories.length > 0 && (
        <section className="avatar-library__staged" aria-label={t('此刻脉络', 'Current context')}>
          <h3>{t('此刻脉络', 'Current context')}</h3>
          {stagedMemories.map((memory) => (
            <div key={memory.id} className="avatar-library__row-wrap">
              <button
                type="button"
                className="avatar-library__row"
                onClick={() => onSelect(memory)}
              >
                <span className="avatar-library__row-content">
                  <span>{selfMemoryVoice(memory.statement)}</span>
                  <small className="avatar-library__privacy">
                    {memory.privacy.aiVisible ? (
                      <AIVisibleIcon label={t('AI 可见', 'Visible to AI')} />
                    ) : (
                      <>
                        <PrivateVisibilityIcon />
                        {t('仅自己可见')}
                      </>
                    )}
                  </small>
                </span>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </div>
          ))}
        </section>
      )}
      {showPortrait && portraitMemories.length > 0 && (
        <section
          className="avatar-library__portrait-feed"
          aria-label={t('已确认画像', 'Confirmed portrait')}
        >
          {portraitMemories.map((memory) => (
            <div key={memory.id} className="avatar-library__row-wrap">
              <button
                type="button"
                className="avatar-library__row"
                onClick={() => onSelect(memory)}
              >
                <span className="avatar-library__row-content">
                  <span>{selfMemoryVoice(memory.statement)}</span>
                  <small className="avatar-library__privacy">
                    {memory.privacy.aiVisible ? (
                      <AIVisibleIcon label={t('AI 可见', 'Visible to AI')} />
                    ) : (
                      <>
                        <PrivateVisibilityIcon />
                        {t('仅自己可见')}
                      </>
                    )}
                  </small>
                </span>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
              {onDiscussMemory && (
                <button
                  type="button"
                  className="avatar-library__row-discuss"
                  onClick={() => onDiscussMemory(memory)}
                >
                  {t('聊聊这条', 'Discuss')}
                </button>
              )}
            </div>
          ))}
        </section>
      )}
      {observingCandidates.length > 0 && (
        <details className="avatar-library__observing">
          <summary>
            {t(
              `还在观察中（${observingCandidates.length} 条线索）`,
              `Still observing (${observingCandidates.length})`,
            )}
          </summary>
          <p className="avatar-inbox-proposals__hint">
            {t(
              '以下观察线索尚需更多独立经历或跨会话印证，达到门槛后才会请你确认。',
              'These observations need more independent experiences or sessions before confirmation.',
            )}
          </p>
          {observingCandidates.map((memory) => (
            <p key={memory.id} className="avatar-library__observing-item">
              {selfMemoryVoice(memory.statement)}
            </p>
          ))}
        </details>
      )}
    </>
  );
}
