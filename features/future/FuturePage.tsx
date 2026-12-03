import '../../styles/lazy/future.css';
import { SilkSegmentedTabs } from '../../components/silk/SilkSegmentedTabs';
import { useEffect, useRef, useState } from 'react';
import type { DiaryEntry, Principle } from '../../types';
import type { ActionDraftContext, PracticeReflectionContext } from '../../types/future';
import type { Direction } from '../../types/futureDirection';
import type { MobileMainTab } from '../mobile/types';
import { useFuture } from '../../hooks/useFuture';
import {
  saveDirection,
  deleteDirection,
  setDirectionStatus,
  completeCurrentStep,
  adjustCurrentStep,
  recordAdvance,
  recordObstacle,
} from '../../services/futureRepository';
import { DirectionDetails } from './DirectionDetails';
import { ProgressCard } from './ProgressCard';
import { DirectionCard } from './DirectionCard';
import { FutureEditor, type Editor } from './FutureEditor';
import { futureCopy } from './futureCopy';

interface FuturePageProps {
  language?: 'zh' | 'en';
  archiveMode?: boolean;
  entries: DiaryEntry[];
  onSelectEntry: (entry: DiaryEntry) => void;
  onNavigateModule?: (tab: MobileMainTab) => void;
  onReflectInPast?: (context: PracticeReflectionContext) => void;
  initialGoalId?: string;
  initialActionContext?: ActionDraftContext | null;
  principles?: Principle[];
}
export function FuturePage({
  language = 'zh',
  archiveMode = false,
  initialGoalId,
  initialActionContext,
  onReflectInPast,
}: FuturePageProps) {
  const { state, ready, error, refresh, protectedVault } = useFuture();
  const c = futureCopy[language];
  const [view, setView] = useState<'direction' | 'progress'>('direction');
  const initialized = useRef(false);
  const [pendingStep, setPendingStep] = useState<string | null>(null);
  useEffect(() => {
    if (!ready || initialized.current) return;
    initialized.current = true;
    if (!archiveMode && state.directions.some((d) => d.status === 'active' && d.currentStep?.text))
      setView('progress');
  }, [ready, archiveMode, state.directions]);
  const progress = state.directions.filter(
    (d) => d.status === 'active' && (d.currentStep?.text || d.id === pendingStep),
  );
  const [archived, setArchived] = useState(archiveMode);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = state.directions.find((d) => d.id === selectedId);
  const visible = state.directions.filter((d) =>
    archived ? d.status !== 'active' : d.status === 'active',
  );
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const handoff = useRef('');
  useEffect(() => {
    if (!initialActionContext || handoff.current === JSON.stringify(initialActionContext)) return;
    handoff.current = JSON.stringify(initialActionContext);
    setEditor({ kind: 'direction', context: initialActionContext });
  }, [initialActionContext]);
  useEffect(() => {
    const direction = state.directions.find((d) => d.id === initialGoalId);
    if (direction) setArchived(direction.status !== 'active');
  }, [initialGoalId, state.directions]);
  const run = async (task: () => Promise<unknown>) => {
    if (saving.current) return false;
    saving.current = true;
    setBusy(true);
    setNotice('');
    try {
      await task();
      await refresh();
      return true;
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : c.failed);
      return false;
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };
  const submit = async (data: FormData) => {
    if (!editor) return false;
    const text = String(data.get('text') ?? '').trim();
    return run(async () => {
      if (editor.kind === 'direction') {
        await saveDirection(
          {
            id: editor.direction?.id,
            title: text,
            why: String(data.get('why') ?? ''),
            aiVisibility: data.get('private') === 'private' ? 'private' : 'allowed',
            nextStep: String(data.get('nextStep') ?? ''),
            sourceEntryIds: editor.context
              ? [
                  ...new Set(
                    [
                      editor.context.sourceEntryId,
                      ...(editor.context.evidenceEntryIds ?? []),
                    ].filter((id): id is string => !!id),
                  ),
                ]
              : editor.direction?.sourceEntryIds,
          },
          editor.direction?.updatedAt,
        );
      } else if (editor.kind === 'step') await adjustCurrentStep(editor.direction.id, text);
      else if (editor.kind === 'advance') await recordAdvance(editor.direction.id, text);
      else await recordObstacle(editor.direction.id, text);
    });
  };
  const open = (kind: Editor['kind'], direction?: Direction) => {
    setNotice('');
    setEditor({ kind, direction } as Editor);
  };
  if (protectedVault)
    return (
      <section className="future-page">
        <p role="status">{c.locked}</p>
      </section>
    );
  return (
    <section className="future-page" aria-label={c.heading}>
      <header className="future-header">
        <SilkSegmentedTabs<'direction' | 'progress'>
          label={c.heading}
          tabs={[
            { id: 'direction', label: c.title },
            { id: 'progress', label: c.progress },
          ]}
          value={view}
          onChange={setView}
        />
        <button disabled={!ready || busy} onClick={() => open('direction')}>
          {c.create}
        </button>
      </header>
      {!ready && <p role="status">{error || c.loading}</p>}
      {error && <button onClick={() => void refresh()}>{c.retry}</button>}
      {notice && <p role="alert">{notice}</p>}
      {view === 'direction' && (
        <div className="future-status-filter" role="group" aria-label={c.status}>
          <button aria-pressed={!archived} onClick={() => setArchived(false)}>
            {c.active}
          </button>
          <button aria-pressed={archived} onClick={() => setArchived(true)}>
            {c.archived}
          </button>
        </div>
      )}
      {view === 'direction' && visible.length > 0 && (
        <section aria-label={archived ? c.archived : c.title}>
          <div className="future-directions">
            {visible.map((direction) => (
              <DirectionCard
                key={direction.id}
                direction={direction}
                language={language}
                busy={busy}
                open={() => setSelectedId(direction.id)}
                edit={() => open('direction', direction)}
                changeStatus={(status) => void run(() => setDirectionStatus(direction.id, status))}
                remove={() => {
                  if (window.confirm(c.deleteConfirm))
                    void run(() => deleteDirection(direction.id));
                }}
              />
            ))}
          </div>
        </section>
      )}
      {view === 'progress' && progress.length > 0 && (
        <section aria-label={c.progress}>
          <div className="future-progress">
            {progress.map((direction) => (
              <ProgressCard
                key={direction.id}
                direction={direction}
                language={language}
                busy={busy}
                events={state.events.filter((e) => e.directionId === direction.id)}
                open={() => setSelectedId(direction.id)}
                complete={async () => {
                  setPendingStep(direction.id);
                  const ok = await run(() => completeCurrentStep(direction.id));
                  if (!ok) setPendingStep(null);
                  return ok;
                }}
                dismiss={() => setPendingStep(null)}
                save={(kind, text) =>
                  run(() =>
                    kind === 'step'
                      ? adjustCurrentStep(direction.id, text)
                      : kind === 'advance'
                        ? recordAdvance(direction.id, text)
                        : recordObstacle(direction.id, text),
                  )
                }
              />
            ))}
          </div>
        </section>
      )}
      {ready && view === 'progress' && !progress.length && (
        <div className="future-empty">
          <button
            onClick={() => {
              setArchived(false);
              setView('direction');
            }}
          >
            {c.goDirection}
          </button>
        </div>
      )}
      {ready && view === 'direction' && !visible.length && (
        <div className="future-empty">{archived ? c.emptyArchive : null}</div>
      )}
      {selected && (
        <DirectionDetails
          key={selected.id}
          notice={notice}
          direction={selected}
          language={language}
          busy={busy}
          events={state.events.filter((e) => e.directionId === selected.id)}
          save={async (text) => {
            const ok = await run(() => adjustCurrentStep(selected.id, text));
            if (ok) {
              setView('progress');
              setSelectedId(null);
            }
            return ok;
          }}
          close={() => {
            if (!saving.current) setSelectedId(null);
          }}
          onReflectInPast={onReflectInPast}
        />
      )}
      {editor && (
        <FutureEditor
          key={`${editor.kind}:${editor.direction?.id ?? 'new'}`}
          editor={editor}
          language={language}
          busy={busy}
          notice={notice}
          submit={submit}
          close={() => setEditor(null)}
        />
      )}
    </section>
  );
}
