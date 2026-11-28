import '@testing-library/jest-dom/vitest';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { FutureState } from '../../types/future';
import { FutureProgressStream } from './FutureProgressStream';

describe('FutureProgressStream legacy projection', () => {
  it('merges historical practice, goal feedback and events without losing structured detail', () => {
    const state: FutureState = {
      schemaVersion: 1, revision: 0, visions: [], items: [], revisions: [], closures: [], receipts: [],
      goals: [{ id: 'goal', title: '旧方向', status: 'active', measurement: { kind: 'quantity', target: 10, unit: '次', precision: 0, distinctItems: true }, tags: [], revision: 1, createdAt: 1, updatedAt: 1 }],
      practiceRecords: [{ id: 'practice', actionId: 'old-action', goalId: 'goal', status: 'partial', note: '做了一部分', nextStep: 'continue', nextAction: '明天继续', principleFeedback: { principleId: 'principle', principleText: '保持节奏', outcome: 'helpful' }, occurredOn: '2026-11-25', createdAt: 2 }],
      goalFeedbackRecords: [{ id: 'feedback', goalId: 'goal', goalTitle: '旧方向', goalRevision: 1, decision: 'adjust', note: '缩小目标', nextStep: '每天一次', occurredOn: '2026-11-26', createdAt: 3 }],
      events: [{ id: 'event', goalId: 'goal', operationId: 'op', semanticKey: 'key', value: { kind: 'quantity', amount: 2 }, occurredOn: '2026-11-27', sourceState: 'standalone', confirmedBy: 'user', status: 'valid', goalRevision: 1, createdAt: 4, actionFeedback: { status: 'partial', note: '有点累', nextStep: 'adjust' } }],
    };
    render(<FutureProgressStream state={state} goalId="goal" actionIds={['action']} />);
    const stream = screen.getByRole('region', { name: '进展记录' });
    const rows = within(stream).getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent('2 次');
    expect(rows[0]).toHaveTextContent('有点累');
    expect(rows[1]).toHaveTextContent('每天一次');
    expect(rows[2]).toHaveTextContent('明天继续');
    expect(rows[2]).toHaveTextContent('保持节奏');
  });
});
