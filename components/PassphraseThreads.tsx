import { useId } from 'react';

// The two strands share their six anchors with the HTML grid. Only the
// confirmation pulse travels round the ends, from Length to Match.
const upper = 'C106 20 129 34 180 27 S259 21 300 27';
const lower = 'C105 91 146 79 180 85 S258 90 300 85';
const left = 'C14 34 6 37 6 55 S18 80 60 85';
const right = 'C346 34 354 37 354 55 S342 80 300 85';
const paths = [`M60 27 ${upper} ${right}`, `M60 27 ${left} ${lower}`];

export function PassphraseThreads({ ready }: { ready: boolean }) {
  const id = useId();
  return (
    <svg
      className="space-threads"
      viewBox="0 0 360 126"
      preserveAspectRatio="none"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" x2="360">
          <stop stopColor="var(--accent-silk-top)" stopOpacity="0" />
          <stop offset=".17" stopColor="var(--ds-accent)" />
          <stop offset=".34" stopColor="var(--accent-silk-bottom)" />
          <stop offset=".5" stopColor="var(--ds-accent)" />
          <stop offset=".67" stopColor="var(--accent-silk-bottom)" />
          <stop offset=".83" stopColor="var(--ds-accent)" />
          <stop offset="1" stopColor="var(--accent-silk-top)" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={id + '-light'}>
          <stop stopColor="var(--accent-link)" />
          <stop offset=".21" stopColor="var(--accent-silk-hover-bottom)" stopOpacity=".77" />
          <stop offset="1" stopColor="var(--accent-silk-top)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g className="space-strands" stroke={`url(#${id})`}>
        <path d={`M2 30 Q33 31 60 27 ${upper} Q331 32 358 24`} />
        <path d={`M2 81 Q35 82 60 85 ${lower} Q333 81 358 83`} />
        <path
          opacity=".38"
          d="M22 26 Q38 29 60 27 C99 24 141 35 180 27 S252 24 300 27 Q332 30 340 30"
        />
        <path
          opacity=".38"
          d="M27 85 Q44 83 60 85 C92 87 140 80 180 85 S269 94 300 85 Q319 80 342 79"
        />
      </g>
      {ready && (
        <g className="space-pulse">
          <path d={`M60 27 ${left}`} />
          <path d={`M300 27 ${right}`} />
          {paths.map((d) => (
            <g key={d} style={{ offsetPath: `path('${d}')` }}>
              <ellipse rx="17" ry="4.5" fill={`url(#${id}-light)`} />
              <ellipse rx="4" ry=".75" fill="var(--ds-surface)" />
            </g>
          ))}
        </g>
      )}
    </svg>
  );
}
