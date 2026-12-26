import type { FC, ReactNode } from 'react';
import { useLayoutEffect, useRef } from 'react';
import { useSystemClose } from '../../hooks/useSystemClose';
import './silk.css';

export interface SilkModalProps {
  open: boolean;
  title: string;
  children: ReactNode;
  onClose: () => void;
  className?: string;
  dismissOnBackdrop?: boolean;
  handleSystemClose?: boolean;
}

export const SilkModal: FC<SilkModalProps> = ({
  open,
  title,
  children,
  onClose,
  className = '',
  dismissOnBackdrop = false,
  handleSystemClose = false,
}) => {
  useSystemClose(open && handleSystemClose, onClose);
  const dialogRef = useRef<HTMLElement>(null);
  // Refresh the close guard without restarting the focus lifecycle on each edit.
  const requestClose = useRef(onClose);
  useLayoutEffect(() => {
    requestClose.current = onClose;
  }, [onClose]);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusable = () =>
      Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button, input:not([type="hidden"]), textarea, select, summary, a[href], [tabindex]',
        ),
      ).filter(
        (item) =>
          item.tabIndex >= 0 &&
          !item.matches(':disabled, [hidden], details:not([open]) > :not(summary) *'),
      );

    const items = focusable();
    const initial =
      dialog.querySelector<HTMLElement>('[data-initial-focus][tabindex="-1"]:not([hidden])') ??
      items.find((item) => item.hasAttribute('data-initial-focus')) ??
      items.find((item) => item.hasAttribute('data-cancel')) ??
      items[0];
    (dialog.querySelector('fieldset[disabled]') ? dialog : (initial ?? dialog)).focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        requestClose.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const controls = focusable();
      const first = controls[0] ?? dialog;
      const last = controls[controls.length - 1] ?? dialog;
      if (
        document.activeElement === dialog ||
        document.activeElement === (event.shiftKey ? first : last)
      ) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    };
    const backdrop = dialog.parentElement;
    const onBackdrop = (event: MouseEvent) => {
      if (event.target === backdrop) requestClose.current();
    };
    if (dismissOnBackdrop) backdrop?.addEventListener('click', onBackdrop);
    document.addEventListener('keydown', onKey);
    return () => {
      backdrop?.removeEventListener('click', onBackdrop);
      document.removeEventListener('keydown', onKey);
      previousFocus?.focus({ preventScroll: true });
    };
  }, [open, dismissOnBackdrop]);
  if (!open) return null;
  return (
    <div className="silk-modal-backdrop">
      <section
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`silk-modal ${className}`.trim()}
      >
        <h2>{title}</h2>
        {children}
      </section>
    </div>
  );
};
