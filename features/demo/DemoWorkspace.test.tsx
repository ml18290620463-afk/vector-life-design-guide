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

  it('supports cancelling principle writing, appends numbered principles, and locates the original entry', () => {
    const scrollIntoView = vi.fn();
    HTMLElement.prototype.scrollIntoView = scrollIntoView;
    render(<DemoWorkspace language="zh" onExit={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: '现在' }));
    fireEvent.change(screen.getByRole('textbox', { name: '此刻发生了什么？' }), {
      target: { value: '我的临时试用记录' },
    });
    fireEvent.click(screen.getByRole('button', { name: '保存到过去' }));
    fireEvent.click(screen.getByRole('button', { name: '提炼原则' }));

    expect(screen.getByRole('textbox', { name: '写原则' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: '取消' }));
    expect(screen.queryByRole('textbox', { name: '写原则' })).toBeNull();
    expect(screen.queryByTestId('demo-extracted-principle')).toBeNull();
    const cancelledTrial = document.getElementById('demo-trial-entry');
    expect(cancelledTrial).toBeVisible();
    expect(cancelledTrial).toHaveAttribute('data-highlighted', 'true');

    // Escape in principle textarea also returns to the original entry
    fireEvent.click(screen.getByRole('button', { name: '提炼原则' }));
    const escTextarea = screen.getByRole('textbox', { name: '写原则' });
    fireEvent.keyDown(escTextarea, { key: 'Escape' });
    expect(screen.queryByRole('textbox', { name: '写原则' })).toBeNull();
    const escTrial = document.getElementById('demo-trial-entry');
    expect(escTrial).toBeVisible();
    expect(escTrial).toHaveAttribute('data-highlighted', 'true');

    fireEvent.click(screen.getByRole('button', { name: '提炼原则' }));
    fireEvent.change(screen.getByRole('textbox', { name: '写原则' }), {
      target: { value: '新的演示原则' },
    });
    fireEvent.click(screen.getByRole('button', { name: '保存' }));

    const extracted = screen.getByTestId('demo-extracted-principle');
    expect(extracted).toHaveTextContent('04');
    expect(extracted).toHaveTextContent('新的演示原则');

    fireEvent.click(screen.getByRole('button', { name: '带到未来' }));
    fireEvent.click(screen.getByRole('button', { name: '回看原记录' }));

    const trialEntry = document.getElementById('demo-trial-entry');
    expect(trialEntry).not.toBeNull();
    expect(trialEntry).toHaveAttribute('data-highlighted', 'true');
  });
});
