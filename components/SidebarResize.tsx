import { useLayoutEffect, useRef, useState } from 'react';
import { getStoredString, removeStoredValue, setStoredString } from '../services/browserStorage';
import type { Language } from '../types';
import './sidebarResize.css';

const key = 'vector-sidebar-width';
const minimum = 156;
const maximum = 340;
const clamp = (value: number, max: number) => Math.max(minimum, Math.min(max, Math.round(value)));

function limits() {
  const viewport = window.innerWidth;
  return {
    initial: viewport >= 1000 ? 224 : viewport > 980 ? 196 : 176,
    max: clamp(viewport - (viewport >= 860 ? 624 : 564), maximum),
  };
}

export function SidebarResize({ language, panelId }: { language: Language; panelId: string }) {
  const handle = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; width: number } | null>(null);
  const [bounds, setBounds] = useState(limits);
  const [preferred, setPreferred] = useState(() => {
    const saved = Number(getStoredString(key));
    return saved >= minimum && saved <= maximum ? saved : null;
  });
  const [preview, setPreview] = useState<number | null>(null);
  const width = clamp(preview ?? preferred ?? bounds.initial, bounds.max);
  useLayoutEffect(() => {
    const update = () => setBounds(limits());
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  useLayoutEffect(() => {
    const shell = handle.current?.closest<HTMLElement>('.v-shell');
    shell?.style.setProperty('--sidebar-width', width + 'px');
    return () => {
      shell?.style.removeProperty('--sidebar-width');
    };
  }, [width]);

  function commit(next: number | null) {
    const value = next === null ? null : clamp(next, bounds.max);
    setPreferred(value);
    if (value === null) removeStoredValue(key);
    else setStoredString(key, String(value));
  }

  return (
    // A focusable ARIA separator is an interactive window splitter.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <div
      ref={handle}
      className="sidebar-resize"
      role="separator"
      aria-controls={panelId}
      aria-describedby={panelId + '-keys'}
      aria-orientation="vertical"
      aria-label={language === 'zh' ? '调整侧栏宽度' : 'Resize sidebar'}
      aria-valuemin={minimum}
      aria-valuemax={bounds.max}
      aria-valuenow={width}
      aria-valuetext={width + (language === 'zh' ? ' 像素' : ' pixels')}
      title={language === 'zh' ? '拖动调整宽度，双击还原' : 'Drag to resize, double-click to reset'}
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
      onDoubleClick={() => commit(null)}
      onKeyDown={(event) => {
        if (event.key === 'ArrowLeft') commit(width - 8);
        else if (event.key === 'ArrowRight') commit(width + 8);
        else if (event.key === 'Home') commit(minimum);
        else if (event.key === 'End') commit(bounds.max);
        else if (event.key === 'Enter') commit(null);
        else return;
        event.preventDefault();
      }}
      onPointerDown={(event) => {
        if (event.button !== 0 || !event.isPrimary) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { id: event.pointerId, x: event.clientX, width };
      }}
      onPointerMove={(event) => {
        const start = drag.current;
        if (start?.id === event.pointerId) setPreview(start.width + event.clientX - start.x);
      }}
      onPointerUp={(event) => {
        const start = drag.current;
        if (start?.id !== event.pointerId) return;
        if (event.clientX !== start.x) commit(start.width + event.clientX - start.x);
        drag.current = null;
        setPreview(null);
      }}
      onLostPointerCapture={() => {
        drag.current = null;
        setPreview(null);
      }}
    />
  );
}
