import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DemoWorkspace } from './DemoWorkspace';

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
});

describe('Demo workspace isolation', () => {
  it('keeps local user storage intact and discards temporary changes on exit', () => {
    localStorage.setItem('vector-user-vault', 'encrypted-user-payload');
    sessionStorage.setItem('vector-user-session', 'user-session');
    const onExit = vi.fn();
    const view = render(<DemoWorkspace language="zh" onExit={onExit} />);
    fireEvent.click(screen.getByRole('button', { name: '未来' }));
    fireEvent.click(screen.getByRole('button', { name: /做一个帮助人回看选择的产品/ }));
    expect(screen.queryByRole('textbox', { name: '记录推进' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /查看推进/ }));
    fireEvent.change(screen.getByRole('textbox', { name: '记录推进' }), {
      target: { value: '临时演示推进' },
    });
    fireEvent.click(screen.getByRole('button', { name: '记录' }));
    expect(screen.getByText(/临时演示推进/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: '推进' }));
    expect(screen.getByText('临时演示推进')).toBeVisible();
    expect(screen.queryByText('发出试用邀请')).toBeNull();
    expect(screen.getByText('连续三周保持每周两次')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /连续三周保持每周两次/ }));
    expect(screen.getByText(/把目标拆成小步骤/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /全部推进/ }));
    fireEvent.click(screen.getByRole('button', { name: '定向' }));
    expect(screen.queryByText('临时演示推进')).toBeNull();
    expect(screen.getByText('已归档')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: '退出演示' }));
    expect(onExit).toHaveBeenCalledOnce();
    view.unmount();
    render(<DemoWorkspace language="zh" onExit={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: '未来' }));
    fireEvent.click(screen.getByRole('button', { name: /做一个帮助人回看选择的产品/ }));
    expect(screen.queryByText(/临时演示推进/)).toBeNull();
    expect(localStorage.getItem('vector-user-vault')).toBe('encrypted-user-payload');
    expect(sessionStorage.getItem('vector-user-session')).toBe('user-session');
  });

  it('offers a direct demo-to-first-entry action in both languages', () => {
    const onExit = vi.fn();
    const onStartRecording = vi.fn();
    render(<DemoWorkspace language="zh" onExit={onExit} onStartRecording={onStartRecording} />);
    fireEvent.click(screen.getByRole('button', { name: '结束演示，开始记录我自己的第一条' }));
    expect(onStartRecording).toHaveBeenCalledOnce();
    expect(onExit).not.toHaveBeenCalled();
    cleanup();
    render(<DemoWorkspace language="en" onExit={onExit} />);
    fireEvent.click(screen.getByRole('button', { name: 'Finish demo and record my first entry' }));
    expect(onExit).toHaveBeenCalledOnce();
  });
});
