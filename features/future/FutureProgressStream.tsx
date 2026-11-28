import type { ActionPracticeRecord, FutureState } from '../../types/future';

interface ProgressItem { id: string; at: number; date: string; status: string; text: string; detail?: string }

/** A read-only projection: legacy records stay in their original storage format. */
export function FutureProgressStream({ state, goalId, actionIds }: { state: FutureState; goalId: string; actionIds: string[] }) {
  const practices: ProgressItem[] = (state.practiceRecords ?? [])
    .filter((record) => record.goalId === goalId || actionIds.includes(record.actionId))
    .map((record: ActionPracticeRecord) => ({
      id: `practice:${record.id}`, at: record.createdAt, date: record.occurredOn,
      status: record.status === 'not_completed' ? '阻力' : record.nextStep === 'adjust' ? '调整' : '推进',
      text: record.note || record.actionTitle || '推进了一步',
      detail: [record.nextAction, record.principleFeedback && `原则：${record.principleFeedback.principleText}（${record.principleFeedback.outcome}）`, record.completionDestination === 'past' ? '已沉淀到过去' : undefined].filter(Boolean).join(' · '),
    }));
  const goals: ProgressItem[] = (state.goalFeedbackRecords ?? [])
    .filter((record) => record.goalId === goalId)
    .map((record) => ({
      id: `goal:${record.id}`, at: record.createdAt, date: record.occurredOn,
      status: record.decision === 'adjust' ? '调整' : record.decision === 'end' ? '阻力' : '推进',
      text: record.note || (record.decision === 'complete' ? '完成目标' : record.decision === 'end' ? '归档目标' : record.goalTitle),
      detail: record.nextStep,
    }));
  const events: ProgressItem[] = state.events
    .filter((event) => event.goalId === goalId && event.status === 'valid')
    .map((event) => ({
      id: `event:${event.id}`, at: event.createdAt, date: event.occurredOn,
      status: event.actionFeedback?.status === 'not_completed' ? '阻力' : '推进',
      text: event.value.kind === 'narrative' ? event.value.note : `${event.value.amount} ${state.goals.find((goal) => goal.id === goalId)?.measurement.kind === 'quantity' ? (state.goals.find((goal) => goal.id === goalId)?.measurement as { unit: string }).unit : ''}`.trim(),
      detail: event.actionFeedback && [event.actionFeedback.note, `下一步：${event.actionFeedback.nextStep}`].filter(Boolean).join(' · '),
    }));
  const items = [...practices, ...goals, ...events].sort((a, b) => b.at - a.at);
  return <section className="future-progress-stream" aria-label="进展记录">
    <h3>进展</h3>
    {items.length === 0 ? <p className="future-muted">还没有进展记录</p> : <ol>{items.map((item) => <li key={item.id}>
      <time>{item.date}</time><span className="future-progress-status">{item.status}</span><p>{item.text}</p>
      {item.detail && <small>{item.detail}</small>}
    </li>)}</ol>}
  </section>;
}
