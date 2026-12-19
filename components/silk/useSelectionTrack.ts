import { useLayoutEffect, useRef } from 'react';
import './selection-track.css';

// Follow the rendered highlight, including when a second click interrupts its glide.
function illuminate(rail: HTMLElement, item: HTMLElement) {
  const light = rail.querySelector<HTMLElement>(':scope > .selection-light');
  if (!light?.animate || !rail.dataset.track || !light.offsetWidth) return;
  const vertical = rail.classList.contains('desktop-main-nav__links');
  const tabs = rail.getAttribute('role') === 'tablist';
  const current = new DOMMatrixReadOnly(getComputedStyle(rail, '::before').transform);
  const dx = current.m41 - item.offsetLeft;
  const dy = current.m42 - item.offsetTop;
  const distance = Math.hypot(dx, dy);
  if (distance < 1) return;
  const stretch = Math.min(2.6, 1 + distance / 100);
  const frame = (offset: number, remaining: number, length: number, opacity: number) => ({
    offset,
    transform: `translate(${dx * remaining}px, ${dy * remaining}px) rotate(${vertical ? 90 : 0}deg) scaleX(${length})`,
    opacity: opacity * (tabs ? 0.62 : 1),
  });
  return light.animate(
    [
      frame(0, 1, 0.45, 0),
      frame(0.14, 0.45, stretch, 0.9),
      frame(0.36, 0.075, stretch * 0.8, 1),
      frame(0.65, 0, 0.9, 0.8),
      frame(1, 0, 0.35, 0),
    ],
    { duration: tabs ? 300 : 420 },
  );
}

/** Move only the highlight. Text, hit targets and focus rings stay in place. */
export function useSelectionTrack<T extends HTMLElement>(value: string) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const rail = ref.current;
    if (!rail) return;
    const item = rail.querySelector<HTMLElement>(
      ':scope > [aria-current="page"], :scope > [aria-selected="true"]',
    );
    if (!item) {
      delete rail.dataset.track;
      return;
    }
    const measure = () => {
      const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = item;
      if (!offsetWidth || !offsetHeight) return;
      rail.style.setProperty('--track-x', offsetLeft + 'px');
      rail.style.setProperty('--track-y', offsetTop + 'px');
      rail.style.setProperty('--track-w', offsetWidth + 'px');
      rail.style.setProperty('--track-h', offsetHeight + 'px');
      rail.dataset.track = 'ready';
    };
    const pulse = illuminate(rail, item);
    measure();
    if (typeof ResizeObserver === 'undefined') return () => pulse?.cancel();
    const observer = new ResizeObserver(measure);
    observer.observe(rail);
    // A translated label or late font can change the preceding tabs' widths.
    Array.from(rail.children).forEach((child) => observer.observe(child));
    return () => {
      observer.disconnect();
      pulse?.cancel();
    };
  }, [value]);
  return ref;
}
