import '@testing-library/jest-dom/vitest';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { PastActionDialog } from '../PastActionDialog';
import { SilkModal } from './SilkModal';

afterEach(cleanup);

it('retains focus and selection across renders and handles Escape with the latest callback', () => {
  const initial = vi.fn();
  const current = vi.fn();
  const dialog = (onClose: () => void) => (
    <SilkModal open title="编辑" onClose={onClose}>
      <input aria-label="标题" />
      <input aria-label="行动" defaultValue="ABC" />
      <button disabled>保存</button>
    </SilkModal>
  );
  const { rerender } = render(dialog(initial));
  const first = screen.getByLabelText('标题');
  const last = screen.getByLabelText<HTMLInputElement>('行动');
  expect(first).toHaveFocus();
  last.focus();
  last.setSelectionRange(1, 2);
  rerender(dialog(current));
  expect(last).toHaveFocus();
  expect([last.selectionStart, last.selectionEnd]).toEqual([1, 2]);
  fireEvent.keyDown(last, { key: 'Escape', isComposing: true });
  expect(current).not.toHaveBeenCalled();
  fireEvent.keyDown(last, { key: 'Tab' });
  expect(first).toHaveFocus();
  fireEvent.keyDown(first, { key: 'Tab', shiftKey: true });
  expect(last).toHaveFocus();
  fireEvent.keyDown(last, { key: 'Escape' });
  expect(current).toHaveBeenCalledOnce();
  expect(initial).not.toHaveBeenCalled();
});

it('prioritizes cancel, respects changing busy state and restores the opener', () => {
  const cancel = vi.fn();
  const view = (open: boolean, busy = false) => (
    <>
      <button>打开</button>
      {open && (
        <PastActionDialog title="删除" busy={busy} onCancel={cancel}>
          <button>删除</button>
          <button data-cancel>取消</button>
        </PastActionDialog>
      )}
    </>
  );
  const { rerender } = render(view(false));
  const opener = screen.getByText('打开');
  opener.focus();
  rerender(view(true));
  expect(screen.getByText('取消')).toHaveFocus();
  rerender(view(true, true));
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(cancel).not.toHaveBeenCalled();
  rerender(view(true));
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(cancel).toHaveBeenCalledOnce();
  rerender(view(false));
  expect(opener).toHaveFocus();
});
