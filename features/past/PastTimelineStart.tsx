import { useId } from 'react';
import type { Language } from '../../types';

export function PastTimelineStart({
  language,
  onOpenNow,
}: {
  language: Language;
  onOpenNow: () => void;
}) {
  const ink = useId();
  return (
    <div className="past-start past-first-record">
      <svg viewBox="0 0 184 104" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={ink} x1="0" x2="1" y1=".7" y2=".3">
            <stop stopColor="#e4effb" />
            <stop offset=".55" stopColor="#87b5e0" />
            <stop offset="1" stopColor="#d7e9fc" />
          </linearGradient>
        </defs>
        <path
          d="M11 73Q48 67 91 87Q129 64 173 64M13 67Q55 60 91 84Q121 58 170 56"
          stroke="#b6cee5"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
        <path
          d="M91 84Q55 55 19 58L24 23Q68 22 91 52Q117 25 162 18L167 48Q115 55 91 84Z"
          fill={`url(#${ink})`}
        />
        <path d="M91 84Q113 48 150 36L145 9Q105 23 91 52Z" fill="#bedaf5" />
        <path d="M91 84V52Q106 23 145 9M91 52Q68 22 24 23" stroke="#fff" strokeWidth="2" />
        <path d="M91 84Q117 55 167 48" stroke="#4a7cae" strokeWidth="2" strokeLinecap="round" />
        <circle cx="91" cy="84" r="4.5" fill="#4480b4" stroke="#fff" strokeWidth="2" />
      </svg>
      <p role="status">
        {language === 'zh' ? '过去，从未真正过去。' : 'The past is never truly past.'}
      </p>
      <button type="button" onClick={onOpenNow}>
        {language === 'zh' ? '去记录此刻' : 'Write in Now'}
      </button>
    </div>
  );
}
