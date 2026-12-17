import { useState } from 'react';
import '../styles/lazy/cover.css';
import type { Language, Theme } from '../types';
import './cover/cover.css';
import { SilkVideo } from './cover/SilkVideo';
import { VectorWordmark } from './cover/VectorWordmark';

interface CoverScreenProps {
  onStart: () => void;
  language: Language;
  onSetLanguage: (language: Language) => void;
  theme?: Theme;
  onMigrate?: () => void;
  onTryDemo?: () => void;
}
export const CoverScreen = ({ onStart, onTryDemo, language, onSetLanguage }: CoverScreenProps) => {
  const english = language === 'en';
  const [touchPressed, setTouchPressed] = useState(false);
  return (
    <main className="vector-light-home" data-testid="vector-home" lang={english ? 'en' : 'zh-CN'}>
      <div className="vector-home-stage">
        <div
          className="vector-home-language"
          role="group"
          aria-label={english ? 'Language' : '语言切换'}
        >
          <button
            type="button"
            lang="zh-CN"
            aria-pressed={!english}
            onClick={() => onSetLanguage('zh')}
          >
            中文
          </button>
          <span aria-hidden="true">/</span>
          <button
            type="button"
            lang="en"
            aria-pressed={english}
            onClick={() => onSetLanguage('en')}
          >
            EN
          </button>
        </div>
        <div className="vector-home-copy">
          <h1 className="vector-home-brand" aria-label="VECTOR">
            <VectorWordmark />
          </h1>
          <p className="vector-home-time">
            {english ? 'Record ‖ Past · Present ⇌ Future' : '记录 ‖ 过去·此刻 ⇌ 未来'}
          </p>
          <div className="vector-home-actions">
            <button
              className="vector-home-enter"
              data-testid="cover-initialize"
              data-pressed={touchPressed || undefined}
              type="button"
              onTouchStart={() => setTouchPressed(true)}
              onTouchEnd={() => setTouchPressed(false)}
              onTouchCancel={() => setTouchPressed(false)}
              onClick={onStart}
            >
              <span>{english ? 'Enter' : '进入'}</span>
              <svg viewBox="0 0 28 24" fill="none" aria-hidden="true">
                <path
                  d="M2 12H25M17.5 4.5 25 12l-7.5 7.5"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            {onTryDemo && (
              <button className="vector-home-demo" type="button" onClick={onTryDemo}>
                {english ? 'Try Demo' : '体验演示数据'}
              </button>
            )}
          </div>
        </div>
        <div className="vector-home-art">
          <SilkVideo />
        </div>
      </div>
    </main>
  );
};
