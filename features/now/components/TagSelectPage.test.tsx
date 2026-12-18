import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { TagSelectPage } from './TagSelectPage';
import { STORAGE_KEYS } from '../constants/config';
import { readAnchorGroups, readCustomAnchors } from '../state/nowStorage';
import type { NowDraft } from '../types/now';

const makeDraft = (overrides: Partial<NowDraft> = {}): NowDraft => ({
  text: '',
  materials: [],
  mood_tags: [],
  event_tags: [],
  record_time: '2026-07-09T10:30:00.000Z',
  display_time: '2026年7月9日10点30分',
  updated_at: '2026-07-09T10:30:00.000Z',
  ...overrides,
});

describe('TagSelectPage', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('selects mood and event tags before confirming into draft', () => {
    const setDraft = vi.fn();
    const onBack = vi.fn();

    render(
      <TagSelectPage draft={makeDraft()} setDraft={setDraft} onBack={onBack} showToast={vi.fn()} />,
    );

    fireEvent.click(screen.getByText('开心'));
    fireEvent.click(screen.getByText('学习探索'));
    fireEvent.click(screen.getByRole('button', { name: '返回' }));

    const updater = (draft: NowDraft) =>
      setDraft.mock.calls.reduce((current, [update]) => update(current), draft);
    expect(updater(makeDraft()).mood_tags).toEqual(['开心']);
    expect(updater(makeDraft()).event_tags).toEqual(['学习探索']);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('omits verbose tag tooltips and preserves a historical tag when confirming', () => {
    const setDraft = vi.fn();
    const draft = makeDraft({ event_tags: ['自我实现'] });
    render(
      <TagSelectPage draft={draft} setDraft={setDraft} onBack={vi.fn()} showToast={vi.fn()} />,
    );
    expect(screen.queryByText('居住 · 家务 · 出行')).toBeNull();
    expect(screen.getByRole('button', { name: '自我实现' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    fireEvent.click(screen.getByRole('button', { name: '生活起居' }));
    fireEvent.click(screen.getByRole('button', { name: '返回' }));
    const updater = (draft: NowDraft) =>
      setDraft.mock.calls.reduce((current, [update]) => update(current), draft);
    expect(updater(draft).event_tags).toEqual(['自我实现', '生活起居']);
  });

  it('persists custom anchors and selects them immediately', () => {
    const setDraft = vi.fn();

    render(
      <TagSelectPage
        draft={makeDraft()}
        setDraft={setDraft}
        onBack={vi.fn()}
        showToast={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: '为事件添加自定义锚点' }));
    fireEvent.change(screen.getByLabelText('自定义标签'), { target: { value: '长期主义' } });
    fireEvent.click(screen.getByText('添加'));
    expect(screen.getAllByText('长期主义')).toHaveLength(1);
    expect(readAnchorGroups()).toEqual({ mood: [], event: ['长期主义'] });
    fireEvent.click(screen.getByRole('button', { name: '返回' }));

    expect(readCustomAnchors()).toEqual(['长期主义']);
    const updater = (draft: NowDraft) =>
      setDraft.mock.calls.reduce((current, [update]) => update(current), draft);
    expect(updater(makeDraft()).event_tags).toEqual(['长期主义']);
  });

  it('allows a custom mood anchor while keeping mood optional', () => {
    const setDraft = vi.fn();

    render(
      <TagSelectPage
        draft={makeDraft()}
        setDraft={setDraft}
        onBack={vi.fn()}
        showToast={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: '为心情添加自定义锚点' }));
    fireEvent.change(screen.getByLabelText('自定义标签'), { target: { value: '充满希望' } });
    fireEvent.click(screen.getByText('添加'));
    expect(readAnchorGroups()).toEqual({ mood: ['充满希望'], event: [] });
    fireEvent.click(screen.getByText('学习探索'));
    fireEvent.click(screen.getByRole('button', { name: '返回' }));

    const updater = (draft: NowDraft) =>
      setDraft.mock.calls.reduce((current, [update]) => update(current), draft);
    expect(updater(makeDraft()).mood_tags).toEqual(['充满希望']);
    expect(updater(makeDraft()).event_tags).toEqual(['学习探索']);
  });

  it('removes only the chosen legacy group after explicit confirmation', () => {
    localStorage.setItem(STORAGE_KEYS.customAnchors, JSON.stringify(['长期主义', '开心']));
    const draft = makeDraft({ mood_tags: ['长期主义', '开心'], event_tags: ['长期主义'] });
    const setDraft = vi.fn();
    const { unmount } = render(
      <TagSelectPage draft={draft} setDraft={setDraft} onBack={vi.fn()} showToast={vi.fn()} />,
    );

    expect(screen.queryByRole('button', { name: '删除事件自定义标签 长期主义' })).toBeNull();
    fireEvent.click(screen.getByText('管理'));
    expect(screen.queryByRole('button', { name: '删除心情自定义标签 开心' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '删除事件自定义标签 长期主义' }));
    expect(readAnchorGroups().event).toContain('长期主义');
    fireEvent.click(screen.getByText('确认移除'));
    expect(readAnchorGroups()).toEqual({ mood: ['长期主义', '开心'], event: ['开心'] });
    const updated = setDraft.mock.calls.reduce((current, [update]) => update(current), draft);
    expect(updated.mood_tags).toEqual(['长期主义', '开心']);
    expect(updated.event_tags).toEqual([]);
    expect(draft.event_tags).toEqual(['长期主义']);

    unmount();
    render(
      <TagSelectPage draft={updated} setDraft={vi.fn()} onBack={vi.fn()} showToast={vi.fn()} />,
    );
    expect(screen.getAllByText('长期主义')).toHaveLength(1);
  });

  it('allows confirming without mood or event tags', () => {
    const setDraft = vi.fn();
    const onBack = vi.fn();
    const showToast = vi.fn();

    render(
      <TagSelectPage
        draft={makeDraft()}
        setDraft={setDraft}
        onBack={onBack}
        showToast={showToast}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: '返回' }));
    expect(showToast).not.toHaveBeenCalled();
    const updater = (draft: NowDraft) =>
      setDraft.mock.calls.reduce((current, [update]) => update(current), draft);
    expect(updater(makeDraft()).mood_tags).toEqual([]);
    expect(updater(makeDraft()).event_tags).toEqual([]);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('shows an inline error when custom anchor length is invalid', () => {
    const showToast = vi.fn();

    render(
      <TagSelectPage
        draft={makeDraft()}
        setDraft={vi.fn()}
        onBack={vi.fn()}
        showToast={showToast}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: '为心情添加自定义锚点' }));

    fireEvent.change(screen.getByLabelText('自定义标签'), { target: { value: '长' } });
    fireEvent.click(screen.getByText('添加'));
    expect(screen.getByRole('alert').textContent).toContain('2～12');
    fireEvent.keyDown(screen.getByLabelText('自定义标签'), { key: 'Escape' });
    expect(screen.queryByLabelText('自定义标签')).toBeNull();
  });
});
