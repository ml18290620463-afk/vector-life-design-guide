import { useContext, useLayoutEffect, useRef } from 'react';
import { IllustrationTransition, type Illustration } from './illustrationTransition';
import { paintIllustration } from './paintIllustration';
import './illustration.css';

export function SilkIllustration({
  shape,
  className,
}: {
  shape: Illustration;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const previous = useContext(IllustrationTransition);
  useLayoutEffect(() => {
    const canvas = ref.current;
    if (!canvas || typeof Path2D === 'undefined') return;
    const screen = canvas.getContext('2d');
    if (!screen) return;
    const last = previous?.current;
    const start = performance.now();
    const from = last && start - last.leftAt < 400 ? last.shape : shape;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    const buffer = document.createElement('canvas');
    const half = document.createElement('canvas');
    const downsample = half.getContext('2d');
    if (!downsample) return;
    const ctx = buffer.getContext('2d');
    if (!ctx) return;
    function paint(now: number) {
      const width = canvas.clientWidth;
      if (!width) return;
      const pixels = 2 * Math.round((width * window.devicePixelRatio) / 2);
      if (canvas.width !== pixels || canvas.height !== pixels / 2) {
        canvas.width = pixels;
        canvas.height = pixels / 2;
      }
      // Supersample subpixel strokes and resolve once at the display's native density.
      const high = pixels * (pixels < width * 2 ? 8 : 4);
      if (buffer.width !== high) {
        buffer.width = high;
        buffer.height = high / 2;
        half.width = high / 2;
        half.height = high / 4;
      }
      const t =
        from === shape || reduced.matches || document.documentElement.hasAttribute('data-still')
          ? 1
          : Math.min(1, Math.max(0, (now - start) / 980));
      paintIllustration(ctx, width, from, shape, t * t * t * (10 + t * (6 * t - 15)));
      // Halve in stages: a single GPU resize can skip an entire 0.15px diagonal.
      let source = buffer;
      for (let size = high / 2; size >= pixels; size /= 2) {
        const dest = size === pixels ? screen : source === buffer ? downsample : ctx;
        dest.clearRect(0, 0, size, size / 2);
        dest.drawImage(source, 0, 0, size * 2, size, 0, 0, size, size / 2);
        source = dest.canvas;
      }
      if (t < 1) frame = requestAnimationFrame(paint);
      else {
        buffer.width = 0;
        half.width = 0;
      }
    }
    const refresh = () => {
      cancelAnimationFrame(frame);
      paint(performance.now());
    };
    refresh();
    const observer = new ResizeObserver(() => {
      if (canvas.width !== 2 * Math.round((canvas.clientWidth * window.devicePixelRatio) / 2))
        refresh();
    });
    observer.observe(canvas);
    window.addEventListener('resize', refresh);
    return () => {
      if (previous) previous.current = { shape, leftAt: performance.now() };
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('resize', refresh);
    };
  }, [shape, previous]);
  return (
    <canvas ref={ref} className={className} data-silk-illustration={shape} aria-hidden="true" />
  );
}
