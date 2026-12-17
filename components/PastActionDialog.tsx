import React from 'react';
import { SilkModal } from './silk/SilkModal';

/** Shared modal: Escape cancels, focus returns to the opening control. */
export function PastActionDialog({
  title,
  children,
  onCancel,
  busy = false,
  className = '',
}: {
  title: string;
  children: React.ReactNode;
  onCancel: () => void;
  busy?: boolean;
  className?: string;
}) {
  return (
    <SilkModal
      open
      title={title}
      className={`past-action-dialog ${className}`.trim()}
      onClose={() => {
        if (!busy) onCancel();
      }}
    >
      {children}
    </SilkModal>
  );
}
