import { useId } from 'react';
import { passphraseChecks, validPassphrase } from '../services/spaceKeys';
import type { SpaceText } from './SpaceCredentials';

// Join each pair of dots along the curve. The last stroke closes only after confirmation.
const segments = [
  'M50 24 C82 15 116 36 150 24',
  'M150 24 C183 12 218 35 250 24',
  'M250 24 C304 25 303 77 250 78',
  'M250 78 C216 66 182 90 150 78',
  'M150 78 C119 66 84 90 50 78',
  'M50 78 C-3 77 -4 25 50 24',
];

export function PassphraseLoop({
  pass,
  repeat,
  t,
}: {
  pass: string;
  repeat: string;
  t: SpaceText;
}) {
  const gradient = useId();
  const checks = passphraseChecks(pass);
  const started = !!pass.trim();
  const usable = validPassphrase(pass);
  const matched = usable && repeat === pass;
  const steps: [string, boolean][] = [
    [t('输入口令', 'Started'), started],
    [t('4 个不同字符', '4 distinct'), checks.variety],
    [t('至少 12 位', '12+ chars'), checks.length && checks.size],
    [t('口令可用', 'Valid'), usable],
    [t('再次输入', 'Re-entered'), !!repeat],
    [t('两次一致', 'Match'), matched],
  ];

  return (
    <div className="space-loop" data-ready={matched} data-testid="passphrase-loop">
      <svg viewBox="0 0 300 120" preserveAspectRatio="none" fill="none" aria-hidden>
        <defs>
          <linearGradient
            id={gradient}
            gradientUnits="userSpaceOnUse"
            x1="0"
            x2="300"
            y1="0"
            y2="120"
          >
            <stop stopColor="#98c7df" />
            <stop offset=".48" stopColor="#82b0d9" />
            <stop offset="1" stopColor="#a5b8dd" />
          </linearGradient>
        </defs>
        <path
          className="space-loop-echo"
          d="M4 22 C52 35 66 12 104 24 S180 20 216 24 S254 34 296 15 M4 84 C48 67 76 93 114 78 S161 73 192 80 S255 64 296 90"
        />
        {segments.map((d, i) => (
          <g key={d}>
            <path d={d} stroke="var(--ds-line)" />
            <path
              d={d}
              pathLength="1"
              stroke={`url(#${gradient})`}
              strokeDasharray="1"
              strokeDashoffset={steps[i][1] && steps[(i + 1) % steps.length][1] ? 0 : 1}
            />
          </g>
        ))}
      </svg>
      <ol aria-label={t('口令校验', 'Passphrase checks')}>
        {steps.map(([label, met], i) => (
          <li key={i} data-met={met}>
            <span className="space-dot" aria-hidden />
            {label}
            <span className="sr-only">
              {met ? t('，已完成', ', complete') : t('，未完成', ', pending')}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
