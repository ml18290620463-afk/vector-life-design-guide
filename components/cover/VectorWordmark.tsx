import { useId } from 'react';

export function VectorWordmark() {
  const id = useId();
  return (
    <svg viewBox="0 0 654 112" role="img" aria-label="VECTOR">
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="1" x2="1" y2="0">
          <stop stopColor="#5782a5" />
          <stop offset="0.57" stopColor="#95b9d3" />
          <stop offset="1" stopColor="#759fbe" />
        </linearGradient>
        <linearGradient
          id={`${id}-silver`}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="0"
          x2="4"
          y2="112"
        >
          <stop stopColor="#9aaec1" />
          <stop offset="0.36" stopColor="#d5dfea" />
          <stop offset="0.72" stopColor="#94a8bd" />
          <stop offset="1" stopColor="#8297ae" />
        </linearGradient>
        <g id={`${id}-letters`}>
          <path d="M0 4H15L51 94L87 4H101L57 108H44Z" />
          <path d="M121 4H197V15H121ZM121 97H197V108H121Z" />
          <path d="M316 26L306 33C298 20 287 13 270 13C246 13 229 31 229 56C229 81 246 99 270 99C287 99 299 91 307 78L317 84C307 101 292 110 270 110C239 110 216 87 216 56C216 25 239 2 270 2Q301 2 316 26Z" />
          <path d="M333 4H420V15H383V108H370V15H333Z" />
          <path fillRule="evenodd" d="M488 2a54 54 0 1 0 .01 0ZM488 13a41 43 0 1 0 .01 0Z" />
          <path
            fillRule="evenodd"
            d="M564 108V4H604C629 4 643 16 643 35Q643 58 619 65L653 108H637L605 67H577V108ZM577 15V56H603Q630 56 630 35Q630 15 603 15Z"
          />
        </g>
      </defs>
      {/* A shallow silver side catches light under the ink. Keep the floating strand separate. */}
      <use href={`#${id}-letters`} x="0.6" y="1.65" fill={`url(#${id}-silver)`} />
      <use
        href={`#${id}-letters`}
        fill="#1a3c5e"
        stroke="#f5f9ff"
        strokeOpacity="0.7"
        strokeWidth="0.9"
        strokeLinejoin="round"
        paintOrder="stroke fill"
      />
      <path fill={`url(#${id}-sky)`} d="M121 61C139 41 160 60 184 48C166 71 145 51 121 61Z" />
    </svg>
  );
}
