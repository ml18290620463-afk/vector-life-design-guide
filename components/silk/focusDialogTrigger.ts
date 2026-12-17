import type { MouseEvent } from 'react';

// Safari leaves focus on the page when a button is tapped. Give native and
// Silk dialogs the correct return target before the opening click is handled.
export function focusDialogTrigger(event: MouseEvent<HTMLElement>) {
  if (!(event.target instanceof Element)) return;
  const trigger = event.target.closest<HTMLButtonElement>('button[aria-haspopup="dialog"]');
  if (trigger && !trigger.disabled && trigger !== document.activeElement) {
    trigger.focus({ preventScroll: true });
  }
}
