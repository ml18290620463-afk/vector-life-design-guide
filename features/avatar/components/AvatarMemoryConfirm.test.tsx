import { afterEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { AvatarMemoryConfirm } from './AvatarMemoryConfirm';

afterEach(() => {
  vi.restoreAllMocks();
});

it('makes a proposed change explicit before the user confirms it', () => {
  vi.spyOn(HTMLDialogElement.prototype, 'showModal').mockImplementation(function () {
    this.setAttribute('open', '');
  });
  vi.spyOn(HTMLDialogElement.prototype, 'close').mockImplementation(function () {
    this.removeAttribute('open');
  });
  const confirm = vi.fn();
  render(
    <AvatarMemoryConfirm
      text="我现在更适合在有少量环境声的地方工作"
      nature="explicit"
      tags={[]}
      facets={['preference']}
      candidateKind="preference"
      replacementStatement="我偏好绝对安静的工作环境"
      sourceCount={2}
      sourceRefs={[
        { source: 'message', id: 'a' },
        { source: 'entry', id: 'b' },
      ]}
      onTextChange={vi.fn()}
      onCancel={vi.fn()}
      onConfirm={confirm}
      sending={false}
    />,
  );

  expect(screen.getByRole('heading', { name: '更新这条关于你的理解？' })).toBeTruthy();
  expect(screen.getByText('「我偏好绝对安静的工作环境」')).toBeTruthy();
  const details = screen.getByText('提炼说明');
  expect(details.closest('details')?.open).toBe(false);
  fireEvent.click(details);
  expect(details.closest('details')?.open).toBe(true);
  expect(screen.getByText('依据 1 条过往记录、1 条聊天自述。确认后才会加入记忆库。')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '确认更新' }));
  expect(confirm).toHaveBeenCalledWith([], 'recent_state', 'explicit', undefined, 'private');
});
