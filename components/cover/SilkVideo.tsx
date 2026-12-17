import { useEffect, useRef, useState } from 'react';

const silk = `${import.meta.env.BASE_URL}assets/vector-home/silk-flow-`;
const mobilePortrait = '(max-width: 600px) and (orientation: portrait)';

/** Decorative motion only: the page copy and navigation remain real HTML. */
export function SilkVideo() {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const portrait = window.matchMedia(mobilePortrait);
    const sync = () => {
      if (motion.matches || document.hidden) {
        video.pause();
        return;
      }
      const src = silk + (portrait.matches ? 'mobile.mp4' : 'wide.mp4');
      if (video.getAttribute('src') !== src) {
        setPlaying(false);
        video.src = src;
      }
      void video.play().catch(() => setPlaying(false));
    };
    motion.addEventListener('change', sync);
    portrait.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    sync();
    return () => {
      motion.removeEventListener('change', sync);
      portrait.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
      video.pause();
    };
  }, []);

  return (
    <div className="vector-silk-video" data-playing={playing} aria-hidden="true">
      <picture>
        <source media={mobilePortrait} srcSet={`${silk}mobile.webp`} />
        <img src={`${silk}wide.webp`} alt="" fetchPriority="high" />
      </picture>
      <video
        ref={ref}
        muted
        loop
        playsInline
        preload="none"
        onPlaying={() => setPlaying(true)}
        onError={() => setPlaying(false)}
      />
    </div>
  );
}
