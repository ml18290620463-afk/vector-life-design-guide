export function FutureOrbit() {
  return (
    <svg className="future-orbit" viewBox="0 0 216 116" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="future-silk" x1="0" x2="1" y1="1" y2="0">
          <stop stopColor="#c6ddf5" stopOpacity=".2" />
          <stop offset=".55" stopColor="#a6ceee" />
          <stop offset="1" stopColor="#5188bc" />
        </linearGradient>
      </defs>
      <ellipse cx="107" cy="62" rx="90" ry="31" transform="rotate(-19 107 62)" stroke="#c5d9eb" />
      <path d="M18 80C58 112 133 86 181 16C139 63 66 94 18 80Z" fill="url(#future-silk)" />
      <path
        d="M52 88Q120 90 181 16L177 36M181 16L161 22"
        stroke="#356493"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="52" cy="88" r="5" fill="#4480b4" stroke="white" strokeWidth="2" />
    </svg>
  );
}
