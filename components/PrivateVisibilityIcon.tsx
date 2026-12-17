import React from 'react';
import { LockKeyhole } from 'lucide-react';

/** Decorative privacy marker; the adjacent label supplies the accessible name. */
export function PrivateVisibilityIcon() {
  return (
    <LockKeyhole
      aria-hidden="true"
      size={12}
      strokeWidth={1.6}
      style={{ display: 'inline-block', verticalAlign: '-0.12em', marginRight: 4, flexShrink: 0 }}
    />
  );
}

/** Minimal four-point star indicating the item is visible to AI. */
export function AIVisibleIcon({
  label,
  size = 13,
}: {
  label?: string;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={{ display: 'inline-block', verticalAlign: '-0.12em', flexShrink: 0 }}
    >
      {label ? <title>{label}</title> : null}
      <path
        d="M8 1.5C8.5 5.4 10.6 7.5 14.5 8C10.6 8.5 8.5 10.6 8 14.5C7.5 10.6 5.4 8.5 1.5 8C5.4 7.5 7.5 5.4 8 1.5Z"
        fill="#5588c9"
      />
    </svg>
  );
}
