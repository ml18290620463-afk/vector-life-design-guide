import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { Language } from '../types';
import './materialImageViewer.css';

interface MaterialImageViewerProps {
  language: Language;
  index: number;
  count: number;
  opener: RefObject<HTMLElement | null>;
  onChange: (index: number) => void;
  onClose: () => void;
  children: ReactNode;
}

/** Keep the full image and its controls outside clipped or transformed timeline rows. */
export function MaterialImageViewer({
  language,
  index,
  count,
  opener,
  onChange,
  onClose,
  children,
}: MaterialImageViewerProps) {
  const zh = language === 'zh';
  const surface = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const dialog = surface.current;
    if (!dialog) return;
    const trigger = opener.current;
    dialog.showModal();
    closeButton.current?.focus({ preventScroll: true });
    return () => {
      dialog.close();
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [opener]);

  useLayoutEffect(() => {
    const dialog = surface.current;
    if (!dialog) return;
    // The focused arrow can disappear on the first or last image.
    if (!dialog.contains(document.activeElement) || document.activeElement === dialog) {
      closeButton.current?.focus({ preventScroll: true });
    }
    const onKey = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey ||
        event.metaKey ||
        event.ctrlKey
      )
        return;
      if (event.key === 'Tab') {
        const controls = Array.from(dialog.querySelectorAll('button'));
        const next =
          controls.indexOf(document.activeElement as HTMLButtonElement) + (event.shiftKey ? -1 : 1);
        event.preventDefault();
        controls[(next + controls.length) % controls.length]?.focus({ preventScroll: true });
        return;
      }
      if (!['Escape', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowLeft' && index > 0) onChange(index - 1);
      if (event.key === 'ArrowRight' && index + 1 < count) onChange(index + 1);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [index, count, onChange, onClose]);

  return createPortal(
    <dialog
      className="material-viewer"
      ref={surface}
      aria-label={zh ? '查看图片' : 'View image'}
      aria-modal="true"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <button
        ref={closeButton}
        className="material-viewer__close"
        type="button"
        aria-label={zh ? '关闭' : 'Close'}
        onClick={onClose}
      >
        <X size={21} strokeWidth={1.6} aria-hidden="true" />
      </button>
      <div className="material-viewer__image">{children}</div>
      {count > 1 && (
        <>
          {index > 0 && (
            <button
              className="material-viewer__prev"
              type="button"
              aria-label={zh ? '上一张' : 'Previous image'}
              onClick={() => onChange(index - 1)}
            >
              <ChevronLeft size={24} strokeWidth={1.6} aria-hidden="true" />
            </button>
          )}
          <span className="material-viewer__count" role="status" aria-atomic="true">
            {index + 1} / {count}
          </span>
          {index + 1 < count && (
            <button
              className="material-viewer__next"
              type="button"
              aria-label={zh ? '下一张' : 'Next image'}
              onClick={() => onChange(index + 1)}
            >
              <ChevronRight size={24} strokeWidth={1.6} aria-hidden="true" />
            </button>
          )}
        </>
      )}
    </dialog>,
    document.body,
  );
}
