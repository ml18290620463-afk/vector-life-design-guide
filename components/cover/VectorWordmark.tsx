import { useId } from 'react';

export function VectorWordmark() {
  const id = useId();
  return (
    <svg viewBox="0 0 744 112" role="img" aria-label="VECTOR">
      <defs>
        <linearGradient id={`${id}-ink`} x2="0.2" y2="1">
          <stop stopColor="#193856" />
          <stop offset="1" stopColor="#345371" />
        </linearGradient>
        <linearGradient id={`${id}-wave`} x2="1" y2="0.1">
          <stop stopColor="#577fa3" />
          <stop offset="0.58" stopColor="#a5c6de" />
          <stop offset="1" stopColor="#648dae" />
        </linearGradient>
      </defs>
      <path
        fill={`url(#${id}-ink)`}
        fillRule="evenodd"
        d="M0 4H42V6Q28 6 32 16L64 89L92 17Q96 6 80 6V4H115V6Q102 6 97 17L60 110H57L15 16Q11 6 0 6Z
           M132 4H219L221 26H219Q215 8 192 8H132ZM132 103H192Q215 103 224 81H226L220 108H132Z
           M350 32H347C341 12 327 5 309 5C282 5 268 27 268 55C268 86 283 106 310 106Q337 106 350 80L353 82Q341 110 307 110C274 110 249 90 249 57S274 1 309 1Q325 1 339 7Q345 10 346 3H348Z
           M377 2Q381 4 390 4H462Q471 4 475 2L477 30H474Q471 8 451 8H434V93Q434 105 449 106V108H403V106Q418 105 418 93V8H401Q381 8 378 30H375Z
           M555 1C629 1 629 110 555 110C481 110 481 1 555 1ZM555 5C504 5 504 106 555 106C606 106 606 5 555 5Z
           M639 4H682C732 4 729 49 696 57C711 75 724 106 743 106V108H728C704 108 699 83 680 61H669V94Q669 106 682 106V108H639V106Q653 106 653 94V18Q653 6 639 6ZM669 8V57H678C711 57 712 8 680 8Z"
      />
      <path fill={`url(#${id}-wave)`} d="M132 64C156 40 185 62 214 44C191 72 161 48 132 64Z" />
    </svg>
  );
}
