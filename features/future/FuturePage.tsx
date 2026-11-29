import '../../styles/lazy/future.css';
import { useEffect, useRef, useState } from 'react';
import type { ActionItem, DiaryEntry, Principle } from '../../types';
import type {
  ActionDraftContext,
  Goal,
  PracticeReflectionContext,
  Vision,
} from '../../types/future';
import type { MobileMainTab } from '../mobile/types';
import { useFuture } from '../../hooks/useFuture';
import { useAIVisibilityChoice } from '../../components/AIVisibilityDialog';
import { SilkButton } from '../../components/silk/SilkButton';
import { SilkToast } from '../../components/silk/SilkToast';
import { FutureSectionTabs, type FutureSection } from './FutureSectionTabs';
import { FutureActionCard } from './FutureActionCard';
import { FutureProgressStream } from './FutureProgressStream';
import { FutureEditor, type Editor } from './FutureEditor';
import { GrowthLoopCompletionDialog } from './GrowthLoopCompletionDialog';
import {
  annotateActionPractice,
  deleteFutureAction,
  deleteGoal,
  deleteVision,
  localDate,
  recordActionPractice,
  recordGoalFeedback,
  saveFutureAction,
  saveGoal,
  saveVision,
  setGoalStatus,
} from '../../services/futureRepository';
import './future.css';

interface FuturePageProps {
  archiveMode?: boolean;
  entries: DiaryEntry[];
  onSelectEntry: (entry: DiaryEntry) => void;
  onNavigateModule?: (tab: MobileMainTab) => void;
  onReflectInPast?: (context: PracticeReflectionContext) => void;
  initialGoalId?: string;
  initialActionContext?: ActionDraftContext | null;
  principles?: Principle[];
}
const field = (data: FormData, key: string) => String(data.get(key) ?? '').trim();

export function FuturePage({
  entries,
  onSelectEntry,
  initialGoalId,
  initialActionContext,
  principles = [],
}: FuturePageProps) {
  const { state, actions, ready, error, refresh, protectedVault } = useFuture();
  const visibility = useAIVisibilityChoice('zh', true);
  const [section, setSection] = useState<FutureSection>('active');
  const [editor, setEditor] = useState<Editor | null>(null);
  const [detailGoalId, setDetailGoalId] = useState<string | null>(null);
  const [closingGoal, setClosingGoal] = useState<{
    goal: Goal;
    decision: 'complete' | 'end';
  } | null>(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const opener = useRef<HTMLElement | null>(null);
  const handoff = useRef<string | null>(null);
  useEffect(() => {
    if (!ready || !initialGoalId || handoff.current === initialGoalId) return;
    const goal = state.goals.find((item) => item.id === initialGoalId);
    if (goal) {
      handoff.current = initialGoalId;
      setDetailGoalId(goal.id);
    }
  }, [initialGoalId, ready, state.goals]);
  useEffect(() => {
    if (!initialActionContext || handoff.current === JSON.stringify(initialActionContext)) return;
    handoff.current = JSON.stringify(initialActionContext);
    setEditor({ kind: 'action', context: initialActionContext });
  }, [initialActionContext]);
  const openEditor = (next: Editor) => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setNotice('');
    setEditor(next);
  };
  const run = async (task: () => Promise<unknown>, close = false) => {
    if (saving.current) return false;
    saving.current = true;
    setBusy(true);
    setNotice('');
    try {
      await task();
      await refresh();
      if (close) setEditor(null);
      return true;
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : '保存失败，请重试');
      return false;
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };
  const submit = async (data: FormData) => {
    if (!editor) return false;
    const aiVisibility = await visibility.request();
    if (!aiVisibility) return false;
    if (editor.kind === 'vision')
      return run(() =>
        saveVision({
          ...editor.value,
          text: field(data, 'text'),
          status: (field(data, 'status') || editor.value?.status || 'active') as Vision['status'],
          aiVisibility,
        }),
      );
    if (editor.kind === 'goal') {
      const requestedStatus = field(data, 'status');
      const status: Goal['status'] =
        requestedStatus === 'paused'
          ? 'paused'
          : requestedStatus === 'active'
            ? 'active'
            : (editor.value?.status ?? 'active');
      return run(async () => {
        let current = editor.value;
        if (
          current &&
          (current.status === 'completed' || current.status === 'ended') &&
          current.status !== status
        )
          current = (await setGoalStatus(current.id, status, current.revision)).goal;
        const saved = await saveGoal({
          ...current,
          aiVisibility,
          title: field(data, 'title'),
          visionId: data.has('visionId')
            ? field(data, 'visionId') || undefined
            : (current?.visionId ?? editor.visionId),
          dueDate: data.has('dueDate') ? field(data, 'dueDate') || undefined : current?.dueDate,
          status: current?.status || 'active',
          tags: current?.tags ?? [],
          measurement: current?.measurement ?? { kind: 'narrative' },
        });
        if (saved.status !== status) await setGoalStatus(saved.id, status, saved.revision);
        const firstStep = field(data, 'firstStep');
        const existingStep = editor.value
          ? actions.find(
              (action) =>
                action.goalId === editor.value?.id &&
                !action.archivedToPast &&
                (action.status === 'active' || action.status === 'pending'),
            )
          : undefined;
        if (firstStep && (!existingStep || existingStep.title !== firstStep))
          await saveFutureAction({
            ...existingStep,
            title: firstStep,
            goalId: saved.id,
            status: existingStep?.status ?? 'pending',
            resultIntent: 'outcome',
            aiVisibility,
          });
      });
    }
    const goalId = field(data, 'goalId') || undefined;
    return run(() =>
      saveFutureAction({
        ...editor.context,
        ...editor.value,
        title: field(data, 'title'),
        goalId,
        scheduledOn: data.has('scheduledOn')
          ? field(data, 'scheduledOn') || undefined
          : (editor.value?.scheduledOn ?? editor.scheduledOn),
        status: editor.value?.status ?? 'pending',
        resultIntent: goalId ? 'outcome' : 'preparation',
        aiVisibility,
      }),
    );
  };
  const record = async (action: ActionItem, status: 'partial' | 'not_completed', note: string) => {
    const aiVisibility = await visibility.request();
    if (!aiVisibility) return null;
    let recordId: string | null = null;
    await run(async () => {
      const saved = await recordActionPractice({
        actionId: action.id,
        expectedActionRevision: action.revision ?? 0,
        status,
        note,
        nextStep: 'continue',
        occurredOn: localDate(),
        aiVisibility,
      });
      recordId = saved.id;
    });
    return recordId;
  };
  const goalForAction = (goal: Goal) =>
    actions.find(
      (action) =>
        action.goalId === goal.id &&
        !action.archivedToPast &&
        (action.status === 'active' || action.status === 'pending'),
    );
  const finishStep = async (action: ActionItem) => {
    const aiVisibility = await visibility.request();
    if (!aiVisibility) return;
    await run(() =>
      recordActionPractice({
        actionId: action.id,
        expectedActionRevision: action.revision ?? 0,
        status: 'completed',
        note: '',
        nextStep: 'end',
        occurredOn: localDate(),
        aiVisibility,
      }),
    );
  };
  const visibleGoals = state.goals
    .filter((goal) =>
      section === 'archived'
        ? goal.status === 'completed' || goal.status === 'ended'
        : section === 'incubating'
          ? goal.status === 'paused'
          : goal.status === 'active',
    )
    .sort((a, b) => b.updatedAt - a.updatedAt);
  const visibleVisions = state.visions.filter((vision) =>
    section === 'archived'
      ? vision.status === 'archived'
      : section === 'incubating'
        ? vision.status === 'paused'
        : vision.status === 'active',
  );
  const unlinkedActions = actions.filter(
    (action) =>
      !action.goalId &&
      !action.archivedToPast &&
      (section === 'archived'
        ? action.status === 'completed' || action.status === 'abandoned'
        : section === 'active' && (action.status === 'active' || action.status === 'pending')),
  );
  const detailGoal = state.goals.find((goal) => goal.id === detailGoalId);
  return (
    <main className="future-page">
      {visibility.dialog}
      <header className="future-header">
        <div>
          <h1>未来</h1>
          <p>让方向慢慢清晰</p>
        </div>
        <SilkButton onClick={() => openEditor({ kind: 'goal' })}>+ 新方向</SilkButton>
      </header>
      <FutureSectionTabs section={section} onChange={setSection} />
      {protectedVault ? (
        <p className="future-empty">资料库已锁定。解锁后可查看未来规划。</p>
      ) : error ? (
        <p role="alert">{error}</p>
      ) : !ready ? (
        <p className="future-empty">正在读取…</p>
      ) : (
        <div className="future-list">
          {visibleGoals.map((goal) => {
            const action = goalForAction(goal);
            return (
              <article className="future-direction" key={goal.id}>
                <div className="future-direction__heading">
                  <button onClick={() => setDetailGoalId(goal.id)}>
                    <h2>{goal.title}</h2>
                  </button>
                  <SilkButton
                    variant="ghost"
                    onClick={() => openEditor({ kind: 'goal', value: goal })}
                  >
                    编辑
                  </SilkButton>
                </div>
                {action ? (
                  <FutureActionCard
                    action={action}
                    busy={busy}
                    onEdit={() => openEditor({ kind: 'action', value: action })}
                    onProgress={() => record(action, 'partial', '')}
                    onNote={async (id, note) => {
                      await run(() => annotateActionPractice(id, action.id, note));
                    }}
                    onResistance={(reason) => void record(action, 'not_completed', reason)}
                  />
                ) : (
                  <SilkButton
                    variant="ghost"
                    onClick={() => openEditor({ kind: 'action', goalId: goal.id })}
                  >
                    + 写下最小一步
                  </SilkButton>
                )}
                <button
                  className="future-direction__trail"
                  onClick={() => setDetailGoalId(goal.id)}
                >
                  查看进展 ·{' '}
                  {(state.practiceRecords ?? []).filter(
                    (item) =>
                      item.goalId === goal.id ||
                      actions.some(
                        (candidate) =>
                          candidate.goalId === goal.id && candidate.id === item.actionId,
                      ),
                  ).length +
                    (state.goalFeedbackRecords ?? []).filter((item) => item.goalId === goal.id)
                      .length +
                    state.events.filter(
                      (item) => item.goalId === goal.id && item.status === 'valid',
                    ).length}{' '}
                  个节点
                </button>
              </article>
            );
          })}
          {visibleVisions.map((vision) => (
            <article className="future-direction" key={vision.id}>
              <div className="future-direction__heading">
                <h2>{vision.text}</h2>
                <SilkButton
                  variant="ghost"
                  onClick={() => openEditor({ kind: 'vision', value: vision })}
                >
                  编辑
                </SilkButton>
              </div>
              <p className="future-muted">愿景</p>
            </article>
          ))}
          {unlinkedActions.map((action) => (
            <article className="future-direction" key={action.id}>
              <h2>{action.title}</h2>
              <FutureActionCard
                action={action}
                busy={busy}
                onEdit={() => openEditor({ kind: 'action', value: action })}
                onProgress={() => record(action, 'partial', '')}
                onNote={async (id, note) => {
                  await run(() => annotateActionPractice(id, action.id, note));
                }}
                onResistance={(reason) => void record(action, 'not_completed', reason)}
              />
            </article>
          ))}
          {visibleGoals.length + visibleVisions.length + unlinkedActions.length === 0 && (
            <p className="future-empty">
              {section === 'active'
                ? '从一个想推进的方向开始'
                : section === 'incubating'
                  ? '暂时没有酝酿中的方向'
                  : '还没有归档的方向'}
            </p>
          )}
          {section === 'active' && visibleGoals.length > 3 && (
            <p className="future-muted">同时推进过多容易分散精力，可随时将次要方向移至酝酿中</p>
          )}
        </div>
      )}
      {detailGoal && (
        <div className="future-detail-backdrop">
          <section className="future-detail" aria-label="方向详情">
            <header>
              <SilkButton variant="ghost" onClick={() => setDetailGoalId(null)}>
                返回
              </SilkButton>
              <h2>{detailGoal.title}</h2>
            </header>
            {goalForAction(detailGoal) && (
              <div className="future-detail__step">
                <span>{goalForAction(detailGoal)?.title}</span>
                <SilkButton
                  variant="secondary"
                  disabled={busy}
                  onClick={() => void finishStep(goalForAction(detailGoal)!)}
                >
                  完成这一步
                </SilkButton>
              </div>
            )}
            <FutureProgressStream
              state={state}
              goalId={detailGoal.id}
              actionIds={actions
                .filter((action) => action.goalId === detailGoal.id)
                .map((action) => action.id)}
            />
            <div className="future-detail__footer">
              <SilkButton
                variant="secondary"
                onClick={() => openEditor({ kind: 'goal', value: detailGoal })}
              >
                编辑方向
              </SilkButton>
              {detailGoal.status !== 'completed' && detailGoal.status !== 'ended' && (
                <>
                  <SilkButton
                    variant="secondary"
                    onClick={() => setClosingGoal({ goal: detailGoal, decision: 'complete' })}
                  >
                    完成目标
                  </SilkButton>
                  <SilkButton
                    variant="ghost"
                    onClick={() => setClosingGoal({ goal: detailGoal, decision: 'end' })}
                  >
                    归档 / 停止
                  </SilkButton>
                </>
              )}
            </div>
          </section>
        </div>
      )}
      {closingGoal && (
        <GrowthLoopCompletionDialog
          goal={closingGoal.goal}
          decision={closingGoal.decision}
          onClose={() => setClosingGoal(null)}
          onConfirm={async (decision, note) => {
            const aiVisibility = await visibility.request();
            if (!aiVisibility) return;
            const saved = await run(() =>
              recordGoalFeedback({
                goalId: closingGoal.goal.id,
                expectedGoalRevision: closingGoal.goal.revision,
                decision,
                note,
                occurredOn: localDate(),
                aiVisibility,
              }),
            );
            if (saved) {
              setClosingGoal(null);
              setDetailGoalId(null);
              setSection('archived');
            }
          }}
        />
      )}
      {editor && !protectedVault && (
        <FutureEditor
          actions={actions}
          entries={entries}
          principles={principles}
          onSelectEntry={onSelectEntry}
          editor={editor}
          state={state}
          opener={opener.current}
          close={() => setEditor(null)}
          busy={busy}
          notice={notice}
          submit={submit}
          onKindChange={(kind) => openEditor({ kind })}
          onArchive={() => {
            if (editor.kind === 'vision' && editor.value)
              void run(() => saveVision({ ...editor.value!, status: 'archived' }), true);
            if (editor.kind === 'goal' && editor.value)
              setClosingGoal({ goal: editor.value, decision: 'end' });
          }}
          onDelete={() => {
            if (!editor.value) return;
            if (editor.kind === 'vision')
              void run(
                () => deleteVision(editor.value!.id, editor.value!.revision, state.revision),
                true,
              );
            else if (editor.kind === 'goal')
              void run(
                () => deleteGoal(editor.value!.id, editor.value!.revision, state.revision),
                true,
              );
            else
              void run(
                () => deleteFutureAction(editor.value!.id, editor.value!.revision ?? 0),
                true,
              );
          }}
        />
      )}
      <SilkToast message={notice || null} onDismiss={() => setNotice('')} />
    </main>
  );
}
