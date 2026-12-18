import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { MasterLockCardChrome } from './MasterLockCardChrome';

describe('MasterLockCardChrome', () => {
  it('keeps decoration hidden from assistive technology and pointer interaction', () => {
    const { container } = render(<MasterLockCardChrome />);
    const decoration = container.firstChild as HTMLElement;
    expect(decoration.getAttribute('aria-hidden')).toBe('true');
    expect(decoration.className).toContain('pointer-events-none');
    expect(decoration.querySelector('button, input, a, [tabindex]')).toBeNull();
  });
});
