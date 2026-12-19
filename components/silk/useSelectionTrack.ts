import { useLayoutEffect, useRef } from 'react';
import './selection-track.css';

/** Move only the highlight. Text, hit targets and focus rings stay in place. */
export function useSelectionTrack<T extends HTMLElement>(value: string) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const rail = ref.current;
    if (!rail) return;
    const item = rail.querySelector<HTMLElement>(
      ':scope > [aria-current="page"], :scope > [aria-selected="true"]',
    );
    if (!value || !item) {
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
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(rail);
    // A translated label or late font can change the preceding tabs' widths.
    Array.from(rail.children).forEach((child) => observer.observe(child));
    return () => observer.disconnect();
  }, [value]);
  return ref;
}
