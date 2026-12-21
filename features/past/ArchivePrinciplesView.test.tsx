import { describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import type { PracticeReflectionContext } from '../../types/future';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ArchivePrinciplesView } from './ArchivePrinciplesView';
import { TRANSLATIONS } from '../../constants';
import type { Principle } from '../../types';

const t = TRANSLATIONS.zh;
const openActions = (text: string) =>
  fireEvent.click(screen.getByRole('button', { name: `原则详情：${text}` }));
const baseProps = {
  t,
  principles: [] as Principle[],
  onAddPrinciple: vi.fn(),
  onDeletePrinciple: vi.fn(),
  onUpdatePrinciple: vi.fn(),
};

function ReflectionFlow({ save }: { save: () => Promise<void> }) {
  const [context, setContext] = useState<PracticeReflectionContext | null>({
    actionId: 'walk',
    practiceRecordId: 'walk-note',
    occurredOn: '2026-09-30',
    actionTitle: '午后散步',
    result: '先试五分钟。',
    nextStep: 'continue',
  });
  return (
    <ArchivePrinciplesView
      {...baseProps}
      displayFirst
      entries={[
        { id: 'trip', content: '去海边', title: '旅行', tags: [], createdAt: 1, isLocked: false },
      ]}
      onAddPrinciple={save}
      practiceReflectionContext={context}
      onPracticeReflectionContextDismiss={() => setContext(null)}
    />
  );
}

describe('ArchivePrinciplesView', () => {
  it('retains a reflection on save failure and consumes it only once after retry', async () => {
    const save = vi
      .fn()
      .mockRejectedValueOnce(new Error('Storage unavailable'))
      .mockResolvedValue(undefined);
    render(<ReflectionFlow save={save} />);
    const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
    click('写原则');
    fireEvent.change(screen.getByLabelText(t.addPrinciple), { target: { value: '先迈出一步' } });
    click('保存');
    await screen.findByRole('alert');
    expect(screen.getByLabelText(t.addPrinciple)).toHaveProperty('value', '先迈出一步');
    click('保存');
    await screen.findByRole('button', { name: '写原则' });
    expect(screen.queryByLabelText('行动沉淀提示')).toBeNull();
    click('写原则');
    fireEvent.change(screen.getByLabelText(t.addPrinciple), { target: { value: '记得防晒' } });
    click('保存');
    await screen.findByRole('button', { name: '写原则' });
    expect(save.mock.calls.map((call) => call[7])).toEqual([['walk-note'], ['walk-note'], []]);
  });

  it('replaces a progress note with a selected entry instead of retaining both', async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    render(<ReflectionFlow save={save} />);
    fireEvent.click(screen.getByRole('button', { name: '写原则' }));
    fireEvent.change(screen.getByLabelText('来源记录'), { target: { value: 'trip' } });
    expect(screen.queryByText(/午后散步/)).toBeNull();
    fireEvent.change(screen.getByLabelText(t.addPrinciple), { target: { value: '记得防晒' } });
    fireEvent.click(screen.getByRole('button', { name: '保存' }));
    await screen.findByRole('button', { name: '写原则' });
    expect(save.mock.calls[0][3]).toEqual(['trip']);
    expect(save.mock.calls[0][7]).toEqual([]);
  });
  it('keeps a principle as material for reflection instead of an action shortcut', () => {
    const principle: Principle = {
      id: 'principle-context',
      text: '先确认事实，再作判断',
      year: 2026,
      createdAt: 1,
      showOnHome: true,
      derivedFromEntryIds: ['entry-a', 'entry-b'],
    };

    render(
      <ArchivePrinciplesView {...baseProps} language="zh" displayFirst principles={[principle]} />,
    );

    expect(screen.getByText('先确认事实，再作判断')).toBeTruthy();
    expect(screen.queryByRole('button', { name: '作为行动依据' })).toBeNull();
  });

  it('keeps an empty principles area focused on extraction', () => {
    render(<ArchivePrinciplesView {...baseProps} />);
    expect(screen.getByRole('button', { name: '萃取' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByLabelText(t.addPrinciple)).toBeTruthy();
    expect(screen.queryByText(t.noPrinciples)).toBeNull();
  });

  it('explains a source-deletion empty state without changing the normal empty state', () => {
    render(<ArchivePrinciplesView {...baseProps} displayFirst emptyReason="source-deletion" />);

    expect(screen.getByText('关联经历及其原则已删除。')).toBeTruthy();
    expect(screen.queryByText(t.noPrinciples)).toBeNull();
  });

  it('keeps the principle library on the results page and opens a clean editor from card actions', async () => {
    const onUpdatePrinciple = vi.fn();
    const principle: Principle = {
      id: 'result-first',
      text: '先确认事实，再作判断',
      year: 2026,
      createdAt: 1,
      showOnHome: true,
    };

    render(
      <ArchivePrinciplesView
        {...baseProps}
        language="zh"
        displayFirst
        principles={[principle]}
        onUpdatePrinciple={onUpdatePrinciple}
      />,
    );

    expect(screen.queryByText('我的沉淀')).toBeNull();
    expect(screen.getByRole('button', { name: '写原则' })).toBeTruthy();
    expect(screen.getByText('先确认事实，再作判断')).toBeTruthy();
    expect(screen.queryByText('形成于 2026')).toBeNull();
    expect(screen.queryByRole('button', { name: '编辑原则：先确认事实，再作判断' })).toBeNull();
    openActions('先确认事实，再作判断');
    expect(screen.getByText('形成于 2026')).toBeTruthy();
    expect(screen.getByRole('button', { name: '编辑原则：先确认事实，再作判断' })).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: /首页展示|在首页呈现|SHOW ON HOME|Hide on home/i }),
    ).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: '编辑原则：先确认事实，再作判断' }));

    expect(screen.getByRole('dialog', { name: '书写原则' })).toBeTruthy();
    expect(screen.getByLabelText('编辑原则：先确认事实，再作判断')).toBeTruthy();
    expect(document.querySelector('.mobile-principles-view__list')).toBeNull();

    fireEvent.change(screen.getByLabelText('编辑原则：先确认事实，再作判断'), {
      target: { value: '先核对事实，再作判断' },
    });
    expect(screen.getByRole('heading', { name: '编辑原则' })).toBeTruthy();
    expect(screen.getByText('这一条')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '保存修改' }));
    await waitFor(() =>
      expect(onUpdatePrinciple).toHaveBeenCalledWith({
        ...principle,
        text: '先核对事实，再作判断',
        application: undefined,
        aiVisibility: 'private',
        aiConsentAt: expect.any(Number),
      }),
    );

    await waitFor(() => expect(screen.queryByRole('dialog', { name: '书写原则' })).toBeNull());
    expect(screen.getByRole('dialog', { name: '原则详情' }).textContent).toContain(
      '先确认事实，再作判断',
    );
  });

  it('records a wording change as a selected principle revision', async () => {
    const onRevisePrinciple = vi.fn();
    const principle: Principle = {
      id: 'revised-principle',
      text: '先确认事实，再作判断',
      year: 2026,
      createdAt: 1,
      showOnHome: true,
    };
    render(
      <ArchivePrinciplesView
        {...baseProps}
        language="zh"
        displayFirst
        principles={[principle]}
        onRevisePrinciple={onRevisePrinciple}
      />,
    );

    openActions('先确认事实，再作判断');
    fireEvent.click(screen.getByRole('button', { name: '编辑原则：先确认事实，再作判断' }));
    fireEvent.change(screen.getByLabelText('编辑原则：先确认事实，再作判断'), {
      target: { value: '先核对事实，再作判断' },
    });
    expect((screen.getByLabelText('记录新的变化') as HTMLInputElement).checked).toBe(false);
    fireEvent.click(screen.getByText('记录新的变化'));
    fireEvent.click(screen.getByRole('button', { name: '保存修改' }));

    await waitFor(() =>
      expect(onRevisePrinciple).toHaveBeenCalledWith(
        principle,
        '先核对事实，再作判断',
        'evolution',
        expect.objectContaining({ aiVisibility: 'private' }),
      ),
    );
  });

  it('omits homepage display controls from principle actions', () => {
    const principle: Principle = {
      id: 'starred-principle',
      text: '把注意力放回能改变的事',
      year: 2026,
      createdAt: 1,
      showOnHome: false,
    };
    render(
      <ArchivePrinciplesView {...baseProps} language="zh" displayFirst principles={[principle]} />,
    );

    openActions(principle.text);
    expect(screen.queryByRole('button', { name: /首页展示|取消首页展示|在首页呈现/ })).toBeNull();
  });

  it('saves a new principle with a clear confirmation action and returns to results', async () => {
    const onAddPrinciple = vi.fn();
    const onManagementChange = vi.fn();

    render(
      <ArchivePrinciplesView
        {...baseProps}
        language="zh"
        displayFirst
        onAddPrinciple={onAddPrinciple}
        onManagementChange={onManagementChange}
      />,
    );

    expect(screen.getByText('经历之后，留下些什么？')).toBeTruthy();
    expect(screen.queryByText('0 条原则')).toBeNull();
    expect(screen.queryByText(t.noPrinciples)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '写原则' }));
    expect(screen.getByRole('heading', { name: '写下原则' })).toBeTruthy();
    expect(screen.getByText('这一条')).toBeTruthy();
    expect(screen.getByPlaceholderText('下次遇到这样的事，我会……')).toBeTruthy();
    fireEvent.change(screen.getByLabelText(t.addPrinciple), {
      target: { value: '先确认事实，再作判断' },
    });
    fireEvent.click(screen.getByRole('button', { name: '保存' }));

    await waitFor(() =>
      expect(onAddPrinciple).toHaveBeenCalledWith(
        '先确认事实，再作判断',
        expect.any(Number),
        false,
        undefined,
        undefined,
        undefined,
        [],
        [],
        'private',
      ),
    );
    await waitFor(() => expect(onManagementChange).toHaveBeenLastCalledWith(false));
    expect(screen.queryByLabelText(t.addPrinciple)).toBeNull();
    expect(screen.getByRole('button', { name: '写原则' })).toBeTruthy();
  });

  it('keeps the exact practice record as the source when an action is distilled', async () => {
    const onAddPrinciple = vi.fn();
    render(
      <ArchivePrinciplesView
        {...baseProps}
        language="zh"
        onAddPrinciple={onAddPrinciple}
        practiceReflectionContext={{
          actionId: 'action-1',
          practiceRecordId: 'practice-2',
          occurredOn: '2026-10-09',
          actionTitle: '确认会议范围',
          result: '已确认范围',
          nextStep: 'end',
        }}
      />,
    );

    fireEvent.change(screen.getByLabelText(t.addPrinciple), {
      target: { value: '会议开始前先确认范围' },
    });
    fireEvent.click(screen.getByRole('button', { name: t.addPrinciple }));

    await waitFor(() =>
      expect(onAddPrinciple).toHaveBeenLastCalledWith(
        '会议开始前先确认范围',
        expect.any(Number),
        false,
        undefined,
        undefined,
        undefined,
        [],
        ['practice-2'],
        'private',
      ),
    );
  });

  it('keeps writing focused and records principle metadata automatically', () => {
    render(<ArchivePrinciplesView {...baseProps} displayFirst language="zh" />);

    fireEvent.click(screen.getByRole('button', { name: '写原则' }));

    expect(screen.getByText('这一条')).toBeTruthy();
    expect(screen.getByRole('button', { name: '保存' })).toBeTruthy();
    for (const hiddenControl of [
      '记录于',
      '更多设置',
      '归档年份',
      '标签（可选）',
      '在首页呈现',
      '关联模式（可选）',
    ]) {
      expect(screen.queryByText(hiddenControl)).toBeNull();
    }
  });

  it('always displays every event tag page even before principles use them', () => {
    render(<ArchivePrinciplesView {...baseProps} language="zh" />);
    [
      '工作事业',
      '财务收支',
      '身心健康',
      '人际交往',
      '家庭亲密',
      '学习探索',
      '兴趣休闲',
      '生活起居',
      '未分类',
    ].forEach((tag) => expect(screen.getByRole('button', { name: tag })).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: '工作事业' }));
    expect(screen.getByText(t.noPrinciples)).toBeTruthy();
  });

  it('typing into the textarea routes through the controlled input', () => {
    render(<ArchivePrinciplesView {...baseProps} />);
    const textarea = screen.getByLabelText(t.addPrinciple) as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: 'Be water' } });
    expect(textarea.value).toBe('Be water');
  });

  it('saves the complete principle at the 120-character boundary', async () => {
    const onAddPrinciple = vi.fn();
    render(<ArchivePrinciplesView {...baseProps} onAddPrinciple={onAddPrinciple} />);
    const text = 'A'.repeat(120);
    fireEvent.change(screen.getByLabelText(t.addPrinciple), { target: { value: text } });
    fireEvent.click(screen.getByRole('button', { name: t.addPrinciple }));
    await waitFor(() => expect(onAddPrinciple).toHaveBeenCalledTimes(1));
    expect(onAddPrinciple.mock.calls[0][0]).toBe(text);
  });

  it('preserves over-limit input and blocks saving with a visible warning', () => {
    render(<ArchivePrinciplesView {...baseProps} />);
    const textarea = screen.getByLabelText(t.addPrinciple) as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: 'A'.repeat(121) } });
    expect(textarea.value.length).toBe(121);
    expect(screen.getByRole('button', { name: t.addPrinciple }).hasAttribute('disabled')).toBe(
      true,
    );
    expect(screen.getByRole('alert').textContent).toContain(t.charLimitWarning);
  });

  it('clicking add with empty input does NOT call onAddPrinciple', () => {
    const onAddPrinciple = vi.fn();
    render(<ArchivePrinciplesView {...baseProps} onAddPrinciple={onAddPrinciple} />);
    // The label and the submit button share the same localised string;
    // pick the actual <button>.
    const button = screen
      .getAllByRole('button')
      .find((b) => b.textContent?.includes(t.addPrinciple));
    expect(button).toBeTruthy();
    fireEvent.click(button!);
    expect(onAddPrinciple).not.toHaveBeenCalled();
  });

  it('clicking add with a non-empty input fires onAddPrinciple with text and year', async () => {
    const onAddPrinciple = vi.fn();
    render(<ArchivePrinciplesView {...baseProps} onAddPrinciple={onAddPrinciple} />);
    fireEvent.change(screen.getByLabelText(t.addPrinciple), {
      target: { value: 'Be water, friend' },
    });
    const button = screen
      .getAllByRole('button')
      .find((b) => b.textContent?.includes(t.addPrinciple));
    fireEvent.click(button!);
    await waitFor(() => expect(onAddPrinciple).toHaveBeenCalledTimes(1));
    const [text, year, showOnHome] = onAddPrinciple.mock.calls[0];
    expect(text).toBe('Be water, friend');
    expect(typeof year).toBe('number');
    expect(showOnHome).toBe(false);
  });

  it('keeps the principle form focused by omitting trigger and response fields', () => {
    render(<ArchivePrinciplesView {...baseProps} language="zh" />);
    expect(screen.queryByText('何时想起它（可选）')).toBeNull();
    expect(screen.queryByText('触发后做什么（可选）')).toBeNull();
    expect(screen.queryByLabelText('触发场景（可选）')).toBeNull();
    expect(screen.queryByLabelText('对应动作（可选）')).toBeNull();
  });

  it('renders a structured principle as a when-do pair', () => {
    render(
      <ArchivePrinciplesView
        {...baseProps}
        language="zh"
        principles={[
          {
            id: 'structured',
            text: '沟通前先对齐',
            year: 2026,
            createdAt: 1,
            showOnHome: true,
            application: { trigger: '重要沟通开始前', action: '写下唯一目标' },
          },
        ]}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: '未分类' }));
    openActions('沟通前先对齐');
    expect(screen.getByText('重要沟通开始前')).toBeTruthy();
    expect(screen.getByText('写下唯一目标')).toBeTruthy();
  });

  it('renders persisted principles grouped by year (descending)', () => {
    const principles: Principle[] = [
      { id: 'p1', text: 'Older', year: 2023, createdAt: 1, showOnHome: true },
      { id: 'p2', text: 'Newer', year: 2025, createdAt: 2, showOnHome: false },
    ];
    render(<ArchivePrinciplesView {...baseProps} principles={principles} />);
    fireEvent.click(screen.getByRole('button', { name: '未分类' }));
    expect(screen.getByText('Older')).toBeTruthy();
    expect(screen.getByText('Newer')).toBeTruthy();
    // Year separators carry the "formed through {year}" label.
    expect(screen.getByText(t.formedThrough.replace('{year}', '2025'))).toBeTruthy();
  });

  it('keeps linked pattern metadata hidden in principle display cards', () => {
    render(
      <ArchivePrinciplesView
        {...baseProps}
        language="zh"
        principles={[
          {
            id: 'p1',
            text: '先行动一步',
            year: 2026,
            createdAt: 1,
            showOnHome: true,
            sourcePatternIds: ['pattern-1'],
          },
        ]}
        patterns={[
          { id: 'pattern-1', statement: '面对压力时，你倾向于推迟行动。', status: 'confirmed' },
        ]}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: '未分类' }));
    expect(screen.queryByText('回应 1 个模式')).toBeNull();
    expect(screen.queryByRole('button', { name: /调整回应：先行动一步/ })).toBeNull();
    expect(screen.queryByText('面对压力时，你倾向于推迟行动。')).toBeNull();
  });

  it('does not summarize linked patterns in principle display cards', () => {
    render(
      <ArchivePrinciplesView
        {...baseProps}
        language="zh"
        principles={[
          {
            id: 'p1',
            text: '先暂停再回应',
            year: 2026,
            createdAt: 1,
            showOnHome: true,
            sourcePatternIds: ['pattern-1', 'pattern-2'],
          },
        ]}
        patterns={[
          { id: 'pattern-1', statement: '被催促时，你容易立刻答应。', status: 'confirmed' },
          { id: 'pattern-2', statement: '压力升高时，你会忽略自己的边界。', status: 'confirmed' },
        ]}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: '未分类' }));
    expect(screen.queryByText('回应 2 个模式')).toBeNull();
    expect(screen.queryByText('被催促时，你容易立刻答应。')).toBeNull();
    expect(screen.queryByText('压力升高时，你会忽略自己的边界。')).toBeNull();
  });

  it('keeps principle writing independent from avatar patterns', async () => {
    const onAddPrinciple = vi.fn();
    render(
      <ArchivePrinciplesView
        {...baseProps}
        language="zh"
        onAddPrinciple={onAddPrinciple}
        patterns={[
          { id: 'pattern-1', statement: '面对压力时，你倾向于推迟行动。', status: 'confirmed' },
        ]}
      />,
    );

    expect(screen.queryByText('关联模式（可选）')).toBeNull();
    expect(screen.queryByText('面对压力时，你倾向于推迟行动。')).toBeNull();

    fireEvent.change(screen.getByLabelText(t.addPrinciple), { target: { value: '先做最小步骤' } });
    fireEvent.click(
      screen.getAllByRole('button').find((button) => button.textContent?.includes(t.addPrinciple))!,
    );
    await waitFor(() =>
      expect(onAddPrinciple).toHaveBeenCalledWith(
        '先做最小步骤',
        expect.any(Number),
        false,
        undefined,
        undefined,
        undefined,
        [],
        [],
        'private',
      ),
    );
  });

  it('creates a principle with system-owned metadata and no manual tag selection', async () => {
    const onAddPrinciple = vi.fn();
    render(<ArchivePrinciplesView {...baseProps} language="zh" onAddPrinciple={onAddPrinciple} />);
    fireEvent.change(screen.getByLabelText(t.addPrinciple), {
      target: { value: '重要事情先开始' },
    });
    fireEvent.click(
      screen.getAllByRole('button').find((button) => button.textContent?.includes(t.addPrinciple))!,
    );
    await waitFor(() =>
      expect(onAddPrinciple).toHaveBeenCalledWith(
        '重要事情先开始',
        new Date().getFullYear(),
        false,
        undefined,
        undefined,
        undefined,
        [],
        [],
        'private',
      ),
    );
    expect(screen.queryByLabelText('标签（可选）')).toBeNull();
  });

  it('filters principles by tag and keeps unclassified principles accessible', () => {
    render(
      <ArchivePrinciplesView
        {...baseProps}
        language="zh"
        principles={[
          {
            id: 'growth',
            text: '每天推进一步',
            tags: ['成长'],
            year: 2026,
            createdAt: 2,
            showOnHome: true,
          },
          {
            id: 'work',
            text: '先对齐目标',
            tags: ['工作'],
            year: 2026,
            createdAt: 1,
            showOnHome: true,
          },
          { id: 'legacy', text: '保留旧原则', year: 2025, createdAt: 0, showOnHome: false },
        ]}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: '成长' }));
    expect(screen.getByText('每天推进一步')).toBeTruthy();
    expect(screen.queryByText('先对齐目标')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '未分类' }));
    expect(screen.getByText('保留旧原则')).toBeTruthy();
    expect(screen.queryByText('每天推进一步')).toBeNull();
  });

  it('separates extraction from each tag display page', () => {
    render(
      <ArchivePrinciplesView
        {...baseProps}
        language="zh"
        principles={[
          {
            id: 'growth',
            text: '每天推进一步',
            tags: ['个人成长'],
            year: 2026,
            createdAt: 2,
            showOnHome: true,
          },
        ]}
      />,
    );
    expect(screen.getByLabelText(t.addPrinciple)).toBeTruthy();
    expect(screen.queryByText('每天推进一步')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: '个人成长' }));
    expect(screen.queryByLabelText(t.addPrinciple)).toBeNull();
    expect(screen.getByText('每天推进一步')).toBeTruthy();
  });

  it('does not render bottom tags or tag editing inside principle cards', () => {
    const { container } = render(
      <ArchivePrinciplesView
        {...baseProps}
        language="zh"
        principles={[
          {
            id: 'p1',
            text: '先倾听',
            tags: ['个人成长'],
            year: 2026,
            createdAt: 1,
            showOnHome: true,
          },
        ]}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: '个人成长' }));
    expect(screen.getByText('先倾听')).toBeTruthy();
    expect(container.querySelector('.mobile-principle-card .principle-tags')).toBeNull();
    expect(screen.queryByRole('button', { name: '编辑标签' })).toBeNull();
  });

  it('does not render principle validation status in display cards', () => {
    render(
      <ArchivePrinciplesView
        {...baseProps}
        language="zh"
        principles={[
          {
            id: 'p1',
            text: '先暂停',
            year: 2026,
            createdAt: 1,
            showOnHome: true,
            helpfulCount: 5,
            recallCount: 2,
          },
        ]}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: '未分类' }));
    expect(screen.queryByText('经验证')).toBeNull();
    expect(screen.queryByText('待复核')).toBeNull();
    expect(screen.queryByText('积累中')).toBeNull();
  });

  it('never exposes homepage pin controls in the legacy section view either', () => {
    const principles: Principle[] = [
      { id: 'p1', text: 'Pin me', year: 2025, createdAt: 1, showOnHome: false },
    ];
    render(<ArchivePrinciplesView {...baseProps} principles={principles} />);
    fireEvent.click(screen.getByRole('button', { name: '未分类' }));
    openActions('Pin me');
    expect(
      screen.queryByRole('button', { name: /SHOW ON HOME|Hide on home|首页展示|在首页呈现/i }),
    ).toBeNull();
  });
});

describe('Past principle failure and exit protection', () => {
  it('retains input when saving fails and allows retry', async () => {
    const save = vi.fn().mockRejectedValueOnce(new Error('disk')).mockResolvedValueOnce(undefined);
    render(<ArchivePrinciplesView {...baseProps} displayFirst onAddPrinciple={save} />);
    fireEvent.click(screen.getByRole('button', { name: '写原则' }));
    fireEvent.change(screen.getByLabelText(t.addPrinciple), { target: { value: '先验证再判断' } });
    fireEvent.click(screen.getByRole('button', { name: '保存' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('操作失败'));
    expect((screen.getByLabelText(t.addPrinciple) as HTMLTextAreaElement).value).toBe(
      '先验证再判断',
    );
    fireEvent.click(screen.getByRole('button', { name: '保存' }));
    await waitFor(() => expect(screen.queryByLabelText(t.addPrinciple)).toBeNull());
    expect(save).toHaveBeenCalledTimes(2);
  });
  it('keeps draft on cancel and discards only with an explicit choice', () => {
    render(<ArchivePrinciplesView {...baseProps} displayFirst />);
    fireEvent.click(screen.getByRole('button', { name: '写原则' }));
    fireEvent.change(screen.getByLabelText(t.addPrinciple), { target: { value: '未保存内容' } });
    fireEvent.click(screen.getByRole('button', { name: '返回' }));
    fireEvent.click(screen.getByRole('button', { name: '继续编辑' }));
    expect((screen.getByLabelText(t.addPrinciple) as HTMLTextAreaElement).value).toBe('未保存内容');
    fireEvent.click(screen.getByRole('button', { name: '返回' }));
    fireEvent.click(screen.getByRole('button', { name: '放弃修改' }));
    expect(screen.queryByLabelText(t.addPrinciple)).toBeNull();
  });
});

it('cancels principle deletion without mutation and retains dialog after a failed delete', async () => {
  const remove = vi.fn().mockRejectedValueOnce(new Error('disk'));
  render(
    <ArchivePrinciplesView
      {...baseProps}
      displayFirst
      onDeletePrinciple={remove}
      principles={[{ id: 'p1', text: '保留原则', year: 2026, createdAt: 1, showOnHome: true }]}
    />,
  );
  openActions('保留原则');
  fireEvent.click(screen.getByRole('button', { name: '删除原则：保留原则' }));
  fireEvent.click(screen.getByRole('button', { name: '取消' }));
  expect(remove).not.toHaveBeenCalled();
  openActions('保留原则');
  fireEvent.click(screen.getByRole('button', { name: '删除原则：保留原则' }));
  fireEvent.click(screen.getByRole('button', { name: '确认删除' }));
  await waitFor(() => expect(remove).toHaveBeenCalledWith('p1'));
  await waitFor(() => expect(screen.getAllByRole('alert').length).toBeGreaterThan(0));
  expect(screen.getByRole('dialog', { name: '删除这条原则？' })).toBeTruthy();
});

it('offers an explicit delete action from the principle list and only deletes after confirmation', async () => {
  const remove = vi.fn();
  render(
    <ArchivePrinciplesView
      {...baseProps}
      displayFirst
      onDeletePrinciple={remove}
      principles={[{ id: 'p1', text: '保留原则', year: 2026, createdAt: 1, showOnHome: true }]}
    />,
  );

  openActions('保留原则');
  fireEvent.click(screen.getByRole('button', { name: '删除原则：保留原则' }));
  expect(screen.getByRole('dialog', { name: '删除这条原则？' })).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: '取消' }));
  expect(remove).not.toHaveBeenCalled();

  openActions('保留原则');
  fireEvent.click(screen.getByRole('button', { name: '删除原则：保留原则' }));
  fireEvent.click(screen.getByRole('button', { name: '确认删除' }));
  await waitFor(() => expect(remove).toHaveBeenCalledWith('p1'));
});

it('does not expose any avatar-pattern linkage in the principle editor', () => {
  render(
    <ArchivePrinciplesView
      {...baseProps}
      displayFirst
      patterns={[{ id: 'yes', statement: '任务不清楚时延后开始', status: 'confirmed' }]}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: '写原则' }));
  expect(screen.queryByText('关联模式（可选）')).toBeNull();
  expect(screen.queryByText('任务不清楚时延后开始')).toBeNull();
});

it('saves optional principle annotations without requiring them', async () => {
  const onAddPrinciple = vi.fn().mockResolvedValue(undefined);
  render(<ArchivePrinciplesView {...baseProps} language="zh" onAddPrinciple={onAddPrinciple} />);
  fireEvent.change(screen.getByLabelText(t.addPrinciple), { target: { value: '先核实，再判断' } });
  fireEvent.click(screen.getByRole('button', { name: /补充说明/ }));
  fireEvent.change(screen.getByLabelText('适用时刻'), { target: { value: '信息不足时' } });
  expect(screen.queryByLabelText('具体做法')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '具体做法' }));
  fireEvent.change(screen.getByLabelText('具体做法'), { target: { value: '找两个独立来源' } });
  fireEvent.click(screen.getByRole('button', { name: '例外情况' }));
  fireEvent.change(screen.getByLabelText('例外情况'), { target: { value: '紧急救助' } });
  fireEvent.click(screen.getByRole('button', { name: /具体做法/ }));
  expect((screen.getByLabelText('具体做法') as HTMLTextAreaElement).value).toBe('找两个独立来源');
  expect(screen.queryByRole('dialog', { name: '补充说明' })).toBeNull();
  fireEvent.keyDown(screen.getByLabelText('具体做法'), { key: 'Escape' });
  expect(screen.queryByLabelText('具体做法')).toBeNull();
  expect(document.activeElement).toEqual(screen.getByRole('button', { name: /补充说明/ }));
  fireEvent.click(screen.getByRole('button', { name: t.addPrinciple }));
  await waitFor(() =>
    expect(onAddPrinciple).toHaveBeenCalledWith(
      '先核实，再判断',
      expect.any(Number),
      false,
      undefined,
      { trigger: '信息不足时', action: '找两个独立来源', exception: '紧急救助' },
      undefined,
      [],
      [],
      'private',
    ),
  );
});

it('opens a saved note first and preserves it when switching topics during edits', async () => {
  const update = vi.fn();
  const principle: Principle = {
    id: 'has-notes',
    text: '保持耐心',
    year: 2026,
    createdAt: 1,
    showOnHome: false,
    application: { trigger: '', action: '数到十' },
  };
  render(
    <ArchivePrinciplesView
      {...baseProps}
      displayFirst
      principles={[principle]}
      onUpdatePrinciple={update}
    />,
  );
  openActions(principle.text);
  fireEvent.click(screen.getByRole('button', { name: '编辑原则：保持耐心' }));
  fireEvent.click(screen.getByRole('button', { name: /补充说明/ }));
  expect((screen.getByLabelText('具体做法') as HTMLTextAreaElement).value).toBe('数到十');
  fireEvent.click(screen.getByRole('button', { name: '适用时刻' }));
  fireEvent.change(screen.getByLabelText('适用时刻'), { target: { value: '想打断别人时' } });
  fireEvent.click(screen.getByRole('button', { name: '保存修改' }));
  await waitFor(() =>
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        application: { trigger: '想打断别人时', action: '数到十' },
      }),
    ),
  );
});

it('limits explicit AI permission to the current draft and defaults the next principle to private', async () => {
  const add = vi.fn();
  render(<ArchivePrinciplesView {...baseProps} displayFirst onAddPrinciple={add} />);
  fireEvent.click(screen.getByRole('button', { name: '写原则' }));
  fireEvent.click(document.querySelector('.principle-access summary')!);
  const checkbox = screen.getByRole('checkbox', { name: '允许分身参考' });
  expect((checkbox as HTMLInputElement).checked).toBe(false);
  fireEvent.click(checkbox);
  expect((checkbox as HTMLInputElement).checked).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: '返回' }));
  fireEvent.click(screen.getByRole('button', { name: '继续编辑' }));
  fireEvent.change(screen.getByLabelText(t.addPrinciple), { target: { value: '先确定边界' } });
  fireEvent.click(screen.getByRole('button', { name: '保存' }));
  await screen.findByRole('button', { name: '写原则' });
  expect(add.mock.calls[0][8]).toBe('allowed');
  fireEvent.click(screen.getByRole('button', { name: '写原则' }));
  fireEvent.click(document.querySelector('.principle-access summary')!);
  expect((screen.getByRole('checkbox', { name: '允许分身参考' }) as HTMLInputElement).checked).toBe(
    false,
  );
});

it('inherits prior permissions without showing another checkbox during correction', async () => {
  const update = vi.fn();
  const principle: Principle = {
    id: 'linked',
    year: 2026,
    createdAt: 1,
    text: '先确认',
    showOnHome: false,
    aiVisibility: 'allowed',
    aiConsentAt: 7,
  };
  render(
    <ArchivePrinciplesView
      {...baseProps}
      displayFirst
      principles={[principle]}
      onUpdatePrinciple={update}
    />,
  );
  openActions(principle.text);
  fireEvent.click(screen.getByRole('button', { name: '编辑原则：先确认' }));
  expect(screen.queryByRole('checkbox', { name: '允许分身参考' })).toBeNull();
  expect(screen.getByText('允许分身参考')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('编辑原则：先确认'), { target: { value: '先核实' } });
  fireEvent.click(screen.getByRole('button', { name: '保存修改' }));
  await screen.findByRole('button', { name: '写原则' });
  expect(update).toHaveBeenCalledWith(
    expect.objectContaining({ text: '先核实', aiVisibility: 'allowed', aiConsentAt: 7 }),
  );
});

it.each([
  ['新建推进', 'progress'],
  ['新建定向', 'direction'],
])('passes the source and principle to %s without opening management', async (label, target) => {
  const practice = vi.fn();
  const principle: Principle = {
    id: 'linked',
    year: 2026,
    createdAt: 1,
    text: '先确认',
    showOnHome: false,
    derivedFromEntryIds: ['source', 'other'],
  };
  render(
    <ArchivePrinciplesView
      {...baseProps}
      displayFirst
      principles={[principle]}
      onOpenFutureAction={practice}
      practiceReflectionContext={{
        actionId: 'action',
        practiceRecordId: 'item',
        occurredOn: '2026-12-11',
        actionTitle: '计划仍在进行',
        result: '本周已尝试',
        nextStep: 'continue',
      }}
    />,
  );
  expect(screen.getByText('本次推进')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /实践这条原则|带到未来/ })).toBeNull();
  openActions('先确认');
  fireEvent.click(screen.getByRole('button', { name: '带到未来：先确认' }));
  if (target === 'direction') fireEvent.click(await screen.findByRole('button', { name: '定向' }));
  fireEvent.click(await screen.findByRole('button', { name: label }));
  await waitFor(() =>
    expect(practice).toHaveBeenCalledWith({
      target,
      sourceEntryId: 'source',
      evidenceEntryIds: ['source', 'other'],
      principleId: 'linked',
      rationale: '先确认',
    }),
  );
});
