import { useSelectionTrack } from './useSelectionTrack';
import type { ReactNode } from 'react';
import './silk.css';

export interface SilkTab<T extends string> {
  id: T;
  label: ReactNode;
  badge?: ReactNode;
}
export interface SilkSegmentedTabsProps<T extends string> {
  tabs: readonly SilkTab<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  className?: string;
}
export function SilkSegmentedTabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
  className = '',
}: SilkSegmentedTabsProps<T>) {
  const track = useSelectionTrack<HTMLDivElement>(value);
  return (
    <div
      ref={track}
      className={`silk-tabs ${className}`.trim()}
      role="tablist"
      tabIndex={-1}
      aria-label={label}
      onKeyDown={(event) => {
        const buttons = Array.from(
          event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
        );
        const current = buttons.indexOf(event.target as HTMLButtonElement);
        const count = buttons.length;
        if (current < 0) return;
        const index = {
          ArrowLeft: (current + count - 1) % count,
          ArrowRight: (current + 1) % count,
          Home: 0,
          End: count - 1,
        }[event.key];
        if (index === undefined) return;
        event.preventDefault();
        buttons[index].focus();
      }}
    >
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={value === tab.id}
          tabIndex={value === tab.id ? 0 : -1}
          className={`silk-tabs__tab ${value === tab.id ? 'silk-tabs__tab--active' : ''}`}
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
          {tab.badge}
        </button>
      ))}
      <span aria-hidden="true" className="selection-light" />
    </div>
  );
}
