import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DesktopMainNav } from './DesktopMainNav';

describe('DesktopMainNav', () => {
  afterEach(cleanup);

  it('renders all main pages and identifies the active one', () => {
    render(<DesktopMainNav activeTab="now" language="en" onNavigate={vi.fn()} />);

    expect(screen.getAllByRole('button')).toHaveLength(4);
    expect(screen.getByRole('button', { name: /^Now/ }).getAttribute('aria-current')).toBe('page');
  });

  it('requests navigation to the selected page', () => {
    const onNavigate = vi.fn();
    render(<DesktopMainNav activeTab="now" language="en" onNavigate={onNavigate} />);

    fireEvent.click(screen.getByRole('button', { name: /^Avatar/ }));

    expect(onNavigate).toHaveBeenCalledWith('avatar');
  });

  it.each([
    ['zh', '主页面导航', '调整侧栏宽度', '方向键', '像素'],
    ['en', 'Main page navigation', 'Resize sidebar', 'arrow keys', 'pixels'],
  ] as const)(
    'associates the %s keyboard splitter with its panel and instructions',
    (language, label, name, tip, unit) => {
      render(<DesktopMainNav activeTab="now" language={language} onNavigate={vi.fn()} />);
      const nav = screen.getByRole('navigation', { name: label });
      const handle = within(nav).getByRole('separator', { name });
      const panel = document.getElementById(handle.getAttribute('aria-controls')!);
      expect(panel).toBe(nav.querySelector('.v-sidebar'));
      expect(handle.getAttribute('aria-valuetext')).toContain(unit);
      expect(
        document.getElementById(handle.getAttribute('aria-describedby')!)?.textContent,
      ).toContain(tip);
    },
  );
});
