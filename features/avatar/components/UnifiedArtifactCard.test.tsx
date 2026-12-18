import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { UnifiedArtifactCard } from './UnifiedArtifactCard';

describe('UnifiedArtifactCard', () => {
  it('keeps the draft label and explicit save action together', () => {
    render(
      <UnifiedArtifactCard kind="record" actions={<button type="button">保存</button>}>
        待保存内容
      </UnifiedArtifactCard>,
    );
    expect(screen.getByText('草稿')).toBeTruthy();
    expect(screen.getByRole('button', { name: '保存' }).closest('article')).toBe(
      screen.getByRole('article'),
    );
    expect(screen.queryByText('已生效')).toBeNull();
    expect(screen.queryByText(/对话回复不会自动保存/)).toBeNull();
  });

  it('does not present a saved artifact as awaiting confirmation', () => {
    render(
      <UnifiedArtifactCard kind="memory" status="active">
        已确认内容
      </UnifiedArtifactCard>,
    );
    expect(screen.getByText('已生效')).toBeTruthy();
    expect(screen.queryByText('草稿')).toBeNull();
    expect(screen.queryByText(/对话回复不会自动保存/)).toBeNull();
  });
});
