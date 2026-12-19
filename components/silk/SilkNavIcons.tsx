import type { FC, SVGProps } from 'react';
export type SilkNavIconName = 'past' | 'now' | 'future' | 'avatar';
export const SilkNavIcon: FC<SVGProps<SVGSVGElement> & { name: SilkNavIconName }> = ({
  name,
  ...props
}) => (
  <svg
    viewBox={name === 'avatar' ? '0 0 16 16' : '0 0 24 24'}
    data-time-icon={name === 'avatar' ? undefined : name}
    width="16"
    height="16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.3"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    {...props}
  >
    {name === 'past' && (
      <path d="M3.35 9A8.85 8.85 0 1 1 3.95 15.9M3.2 4.15V9.2H8.25M12 7.8V12.25L15.1 14.1" />
    )}
    {name === 'now' && (
      <>
        <path d="M3.6 9V6.6Q3.6 3.6 6.6 3.6H9M15 3.6H17.4Q20.4 3.6 20.4 6.6V9M20.4 15V17.4Q20.4 20.4 17.4 20.4H15M9 20.4H6.6Q3.6 20.4 3.6 17.4V15" />
        <circle cx="12" cy="12" r="2.75" fill="currentColor" stroke="none" />
      </>
    )}
    {name === 'future' && (
      <>
        <path d="M3.1 18.8C9.8 18.1 15.2 13.7 19.65 4.95M11.65 6.6 19.95 4.45 21 12.7" />
        <circle cx="5" cy="10" r="1.5" fill="currentColor" stroke="none" />
      </>
    )}
    {name === 'avatar' && (
      <path d="M8 2.5L9.3 6.7L13.5 8L9.3 9.3L8 13.5L6.7 9.3L2.5 8L6.7 6.7L8 2.5Z" />
    )}
  </svg>
);
