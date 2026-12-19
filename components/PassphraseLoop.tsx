import { useId } from 'react';
import { passphraseChecks, validPassphrase } from '../services/spaceKeys';
import type { SpaceText } from './SpaceCredentials';

export function PassphraseLoop({
  pass,
  repeat,
  t,
}: {
  pass: string;
  repeat: string;
  t: SpaceText;
}) {
  const id = useId();
  const checks = passphraseChecks(pass);
  const matched = !!pass && pass === repeat;
  // Character types describe the input. They do not restrict non-Latin passphrases.
  const steps: [string, boolean][] = [
    [t('密令长度', 'Length'), checks.length && checks.size],
    [t('大写信号', 'Uppercase'), /[A-Z]/.test(pass)],
    [t('小写信号', 'Lowercase'), /[a-z]/.test(pass)],
    [t('数字锚点', 'Number'), /[0-9]/.test(pass)],
    [t('符号校验', 'Symbol'), /[\p{P}\p{S}]/u.test(pass)],
    [t('一致校准', 'Match'), matched],
  ];

  return (
    <div
      className="space-loop"
      data-ready={matched && validPassphrase(pass)}
      data-testid="passphrase-loop"
    >
      <svg viewBox="0 0 308 124" preserveAspectRatio="none" fill="none" aria-hidden>
        <defs>
          <linearGradient id={id + '-top'}>
            <stop stopColor="#22d3ee" stopOpacity=".24" />
            <stop offset=".5" stopColor="#d5fcff" stopOpacity=".90" />
            <stop offset="1" stopColor="#86efac" stopOpacity=".38" />
          </linearGradient>
          <linearGradient id={id + '-bottom'}>
            <stop stopColor="#a855f7" stopOpacity=".34" />
            <stop offset=".54" stopColor="#60a5fa" stopOpacity=".76" />
            <stop offset="1" stopColor="#22d3ee" stopOpacity=".44" />
          </linearGradient>
          <linearGradient id={id + '-loop'} x2="1" y2="1">
            <stop stopColor="#22d3ee" stopOpacity=".38" />
            <stop offset=".52" stopColor="#d5fcff" stopOpacity=".88" />
            <stop offset="1" stopColor="#a855f7" stopOpacity=".5" />
          </linearGradient>
        </defs>
        <g className="space-loop-strands">
          <path
            stroke={'url(#' + id + '-top)'}
            strokeWidth="1.18"
            d="M51 24 C82 11 116 38 154 24 C191 10 222 38 257 24"
          />
          <path
            stroke={'url(#' + id + '-bottom)'}
            strokeWidth="1.12"
            d="M51 82 C87 97 116 68 154 82 C192 97 222 69 257 82"
          />
          <path
            stroke="#7eefff"
            strokeOpacity=".36"
            strokeWidth=".9"
            d="M51 24 C29 42 30 64 51 82"
          />
          <path
            stroke="#a855f7"
            strokeOpacity=".38"
            strokeWidth=".9"
            d="M257 24 C280 41 278 64 257 82"
          />
          <path
            stroke="#7eefff"
            strokeOpacity=".2"
            strokeWidth=".44"
            d="M51 24 C34 17 23 21 12 18 M154 24 C166 12 188 12 212 17 M257 24 C276 15 289 15 300 10"
          />
          <path
            stroke="#86abfa"
            strokeOpacity=".23"
            strokeWidth=".44"
            d="M51 82 C74 102 97 104 118 94 M154 82 C174 100 196 102 214 94 M257 82 C276 94 291 88 300 98"
          />
        </g>
        <path
          className="space-loop-echo"
          stroke={'url(#' + id + '-loop)'}
          strokeWidth="1.06"
          d="M51 24 C82 8 117 43 154 24 C192 7 221 43 257 24 C280 38 275 64 257 82 C221 64 191 104 154 82 C116 63 88 104 51 82 C30 66 29 41 51 24"
        />
      </svg>
      <ol aria-label={t('密令特征与确认', 'Passphrase features and confirmation')}>
        {steps.map(([label, met], i) => (
          <li key={i} data-met={met}>
            <span className="space-dot" aria-hidden />
            <span className="space-loop-label">{label}</span>
            <span className="sr-only">
              {met ? t('，已检测到', ', detected') : t('，未检测到', ', not detected')}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
