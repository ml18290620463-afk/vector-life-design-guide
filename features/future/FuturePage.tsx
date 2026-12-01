import '../../styles/lazy/future.css';
import { useEffect, useRef, useState } from 'react';
import type { DiaryEntry, Principle } from '../../types';
import type { ActionDraftContext, PracticeReflectionContext } from '../../types/future';
import type { Direction } from '../../types/futureDirection';
import type { MobileMainTab } from '../mobile/types';
import { useFuture } from '../../hooks/useFuture';
import {
  saveDirection,
  setDirectionStatus,
  completeCurrentStep,
  adjustCurrentStep,
  recordAdvance,
  recordObstacle,
} from '../../services/futureRepository';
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
  const [archived, setArchived] = useState(archiveMode);
  const [editor, setEditor] = useState<Editor | null>(null);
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
            aiVisibility: data.get('privacy') === 'allowed' ? 'allowed' : 'private',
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
        <div>
          <h1>{c.heading}</h1>
          <p>{c.subtitle}</p>
        </div>
        <button disabled={!ready || busy} onClick={() => open('direction')}>
          {c.create}
        </button>
      </header>
      <div className="future-tabs" role="tablist" aria-label={c.heading}>
        <button role="tab" aria-selected={!archived} onClick={() => setArchived(false)}>
          {c.active}
        </button>
        <button role="tab" aria-selected={archived} onClick={() => setArchived(true)}>
          {c.archived}
        </button>
      </div>
      {!ready && <p role="status">{error || c.loading}</p>}
      {error && <button onClick={() => void refresh()}>{c.retry}</button>}
      {notice && <p role="alert">{notice}</p>}
      {!archived && state.directions.filter((d) => d.status === 'active').length > 3 && (
        <p className="future-muted">{c.softLimit}</p>
      )}
      <div className="future-directions">
        {state.directions
          .filter((d) => (archived ? d.status !== 'active' : d.status === 'active'))
          .map((direction) => (
            <DirectionCard
              key={direction.id}
              direction={direction}
              events={state.events.filter((e) => e.directionId === direction.id)}
              language={language}
              busy={busy}
              open={(kind) => open(kind, direction)}
              complete={() => void run(() => completeCurrentStep(direction.id))}
              changeStatus={(status) => void run(() => setDirectionStatus(direction.id, status))}
              onReflectInPast={onReflectInPast}
            />
          ))}
      </div>
      {ready &&
        !state.directions.some((d) =>
          archived ? d.status !== 'active' : d.status === 'active',
        ) && <p className="future-empty">{archived ? c.emptyArchive : c.empty}</p>}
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
