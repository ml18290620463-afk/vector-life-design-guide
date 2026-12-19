import { useEffect, useRef, useState } from 'react';

const silk = `${import.meta.env.BASE_URL}assets/vector-home/silk-flow-`;
const mobilePortrait = '(max-width: 600px) and (orientation: portrait)';

export function SilkVideo({ english }: { english: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const toggle = useRef<() => void>(() => {});
  const [playing, setPlaying] = useState(false);
  const [control, setControl] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const video = element;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const portrait = window.matchMedia(mobilePortrait);
    const formats = video.canPlayType('video/webm; codecs="vp9"') ? ['webm', 'mp4'] : ['mp4'];
    let format = 0;
    let manual = false;
    let paused = false;
    let attempt = 0;
    let timer: number;
    const allowed = () => !document.hidden && !paused && (!motion.matches || manual);

    function stop() {
      attempt++;
      window.clearInterval(timer);
      video.pause();
      setPlaying(false);
    }
    function prompt() {
      stop();
      paused = true;
      setControl(true);
    }
    function fallback() {
      if (!allowed()) return;
      if (format + 1 === formats.length) return prompt();
      format++;
      play();
    }
    function play() {
      if (!allowed()) return stop();
      const id = ++attempt;
      const src = silk + (portrait.matches ? 'mobile.' : 'wide.') + formats[format];
      video.muted = true;
      if (video.getAttribute('src') !== src || video.error) {
        setPlaying(false);
        video.src = src;
      }
      // Some browsers never settle play() when a media request stalls.
      window.clearInterval(timer);
      let time = video.currentTime;
      timer = window.setInterval(() => {
        if (video.currentTime === time) fallback();
        time = video.currentTime;
      }, 6000);
      void video.play().catch((error) => {
        if (attempt !== id || !allowed()) return;
        if (error.name === 'NotAllowedError') prompt();
        else fallback();
      });
    }
    const reset = () => {
      manual = false;
      paused = false;
      format = 0;
      delete video.dataset.manual;
      setControl(motion.matches);
      play();
    };
    toggle.current = () => {
      if (!video.paused && !paused) return prompt();
      manual = true;
      paused = false;
      if (video.error) format = 0;
      video.dataset.manual = 'true';
      play();
    };
    const rotate = () => {
      format = 0;
      play();
    };
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) play();
    };
    motion.addEventListener('change', reset);
    portrait.addEventListener('change', rotate);
    document.addEventListener('visibilitychange', play);
    window.addEventListener('pageshow', restore);
    reset();
    return () => {
      motion.removeEventListener('change', reset);
      portrait.removeEventListener('change', rotate);
      document.removeEventListener('visibilitychange', play);
      window.removeEventListener('pageshow', restore);
      attempt++;
      window.clearInterval(timer);
      video.pause();
    };
  }, []);

  return (
    <>
      <div className="vector-home-art">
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
          />
        </div>
      </div>
      {control && (
        <button type="button" className="vector-silk-control" onClick={() => toggle.current()}>
          {playing ? (english ? 'Pause' : '暂停动画') : english ? 'Play' : '播放动画'}
        </button>
      )}
    </>
  );
}
