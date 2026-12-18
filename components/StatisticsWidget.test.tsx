import { render, screen, cleanup } from '@testing-library/react';
import { StatisticsWidget } from './StatisticsWidget';
import { describe, it, expect, afterEach, vi } from 'vitest';

const mockProps = {
  language: 'zh' as const,
  customIdentity: 'User',
  setCustomIdentity: vi.fn(),
  isUnlocked: true,
  onSetLanguage: vi.fn(),
  setSecurityMode: vi.fn(),
  setIsViewingRecovery: vi.fn(),
  passwordHash: null,
};

describe('StatisticsWidget', () => {
  afterEach(cleanup);

  it('preserves the identity controls without a theme picker', () => {
    render(<StatisticsWidget {...mockProps} />);
    expect(screen.getByText(/航行状态/i)).toBeDefined();
    expect(screen.queryByText(/光影模式|夜幕|晨启/)).toBeNull();
  });
});
