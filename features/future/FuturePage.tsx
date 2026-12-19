import { FutureSources } from './FutureSources';
import '../../styles/lazy/future.css';
import { SilkSegmentedTabs } from '../../components/silk/SilkSegmentedTabs';
import { focusDialogTrigger } from '../../components/silk/focusDialogTrigger';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { DiaryEntry, Principle } from '../../types';
import type { ActionDraftContext, PracticeReflectionContext } from '../../types/future';
import type { Direction, Progress, ProgressNote } from '../../types/futureDirection';
import type { MobileMainTab } from '../mobile/types';
import { useFuture } from '../../hooks/useFuture';
import { useProgressComposeDraft } from './useProgressComposeDraft';
import { changeVisibility } from './FutureVisibility';
import { FutureConfirmModal } from './FutureConfirmModal';
import {
  readFutureSnapshot,
  DirectionChangedError,
  saveDirection,
  deleteDirection,
  setDirectionStatus,
  createProgress,
  updateProgress,
  deleteProgress,
  setProgressDirections,
  setDirectionProgress,
} from '../../services/futureRepository';
import { History, Plus } from 'lucide-react';
import {
  FutureCloseProvider,
  FutureDetailNav,
  useFutureBack,
  useFutureFocus,
} from './FutureNavigation';
import { localDate } from '../../services/futureDomain';
import { FutureOrbit } from './FutureOrbit';
import { ProgressDetails, ProgressOptions } from './ProgressDetails';
import { ActionHistory } from './ActionHistory';
import { lastActivity, progressView } from '../../services/futureProgress';
import { DirectionDetails, DirectionOptions } from './DirectionDetails';
import { ProgressCard } from './ProgressCard';
import { DirectionFilterControl, DirectionList, type DirectionFilter } from './DirectionCard';
import { FutureEditor, type Editor, LinkEditor, linkedIds, type LinkTarget } from './FutureEditor';
import { futureCopy } from './futureCopy';

type Screen = { kind: 'history' } | { kind: 'direction' | 'action'; id: string };
interface FuturePageProps {
  language?: 'zh' | 'en';
  entries: DiaryEntry[];
  onSelectEntry: (entry: DiaryEntry) => void;
  onNavigateModule?: (tab: MobileMainTab) => void;
  onReflectInPast?: (context: PracticeReflectionContext) => void;
  initialGoalId?: string;
  initialActionContext?: ActionDraftContext | null;
  onContextConsumed?: () => void;
  principles?: Principle[];
}
export function FuturePage({
  language = 'zh',
  entries,
  principles,
  onSelectEntry,
  onContextConsumed,
  initialGoalId,
  initialActionContext,
  onReflectInPast,
}: FuturePageProps) {
  const { state, ready, error, refresh, protectedVault } = useFuture();
  const [busy, setBusy] = useState(false);
  const c = futureCopy[language];
  const [view, setView] = useState<'direction' | 'progress'>('direction');
  const [filter, setFilter] = useState<DirectionFilter>('all');
  const initialized = useRef(false);
  const [stack, setStack] = useState<Screen[]>([]);
  const [panel, setPanel] = useState<'more' | LinkTarget | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<
    { kind: 'direction'; direction: Direction } | { kind: 'progress'; item: Progress } | null
  >(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const page = useRef<HTMLElement>(null);
  const screen = stack.at(-1);

  const { items, earlier } = useMemo(() => progressView(state), [state]);
  const ordered = useMemo(
    () => [...items].sort((a, b) => lastActivity(b) - lastActivity(a)),
    [items],
  );
  const progress = ordered.filter((p) => p.endedAt === undefined);
  const history = ordered
    .filter((p) => p.endedAt !== undefined)
    .sort((a, b) => b.endedAt! - a.endedAt!);
  const directions = useMemo(
    () => [...state.directions].sort((a, b) => b.createdAt - a.createdAt),
    [state.directions],
  );
  const selected =
    screen?.kind === 'direction' ? directions.find((d) => d.id === screen.id) : undefined;
  const item = screen?.kind === 'action' ? items.find((p) => p.id === screen.id) : undefined;
  const related = selected ? ordered.filter((p) => p.directionIds.includes(selected.id)) : [];
  const validDetail = selected || item;
  const draftKey = item?.id ?? '';
  const { drafts, hasDraft, writeDraft, draftError, retryDraft, flushComposeDraft } =
    useProgressComposeDraft(draftKey, protectedVault);
  const focus = useFutureFocus(page, ready && !editor && !panel && !confirmDelete && !busy);
  useEffect(() => {
    if (!ready || initialized.current) return;
    initialized.current = true;
    const goal = state.directions.find((d) => d.id === initialGoalId);
    if (goal) setStack([{ kind: 'direction', id: goal.id }]);
    else if (progress.length) setView('progress');
  }, [ready, progress.length, initialGoalId, state.directions]);
  const push = (next: Screen, key: string) => {
    const previous = stack.at(-2);
    if (next.kind !== 'history' && previous?.kind === next.kind && previous.id === next.id) {
      back();
      return;
    }
    focus.enter(key);
    setStack([...stack, next]);
    setNotice('');
  };
  const back = () => {
    focus.back();
    setStack((previous) => previous.slice(0, -1));
    setNotice('');
  };
  const home = (tab: typeof view, key = 'home') => {
    focus.reset(key);
    setStack([]);
    setPanel(null);
    setView(tab);
    setNotice('');
  };
  const sources = (d: Pick<Direction, 'sourcePrincipleId' | 'sourceEntryIds'>) => (
    <FutureSources
      target={d}
      entries={entries}
      principles={principles}
      language={language}
      busy={busy}
      select={(entry) => {
        setPanel(null);
        onSelectEntry(entry);
      }}
    />
  );
  const [notice, setNotice] = useState('');
  const saving = useRef(false);
  const handoff = useRef('');
  useEffect(() => {
    if (!initialActionContext || handoff.current === JSON.stringify(initialActionContext)) return;
    handoff.current = JSON.stringify(initialActionContext);
    setEditor({ kind: initialActionContext.target ?? 'direction', context: initialActionContext });
    onContextConsumed?.();
  }, [initialActionContext, onContextConsumed]);
  const run = async (task: () => Promise<unknown>) => {
    if (saving.current) return false;
    saving.current = true;
    setBusy(true);
    setNotice('');
    try {
      // A pending compose write publishes a vault refresh. Finish it before
      // mutating the item so its older snapshot cannot race the next action.
      await flushComposeDraft();
      await task();
      await refresh();
      return true;
    } catch (cause) {
      if (cause instanceof DirectionChangedError) setNotice(c.directionChanged);
      else setNotice(cause instanceof Error ? cause.message : c.failed);
      return false;
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };
  const open = (next: Editor) => {
    setPanel(null);
    setNotice('');
    setEditor(next);
  };
  const submit = async (data: FormData) => {
    if (!editor) return false;
    const text = String(data.get('text') ?? '').trim();
    let savedNote: ProgressNote | undefined;
    const ok = await run(async () => {
      if (editor.kind === 'direction') {
        const { direction, context } = editor;
        await saveDirection(
          {
            id: direction?.id,
            progressIds: linkedIds(data),
            title: text,
            why: String(data.get('why') ?? ''),
            aiVisibility: direction?.aiVisibility ?? 'private',
            sourcePrincipleId: context?.principleId,
            sourceEntryIds: context
              ? [
                  ...new Set(
                    [context.sourceEntryId, ...(context.evidenceEntryIds ?? [])].filter(
                      (id): id is string => !!id,
                    ),
                  ),
                ]
              : undefined,
          },
          direction?.updatedAt,
        );
        if (!direction) {
          setFilter('all');
          home('direction');
        }
      } else if (editor.kind === 'progress') {
        if (editor.item) await updateProgress(editor.item, { kind: 'rename', text });
        else {
          const source = editor.context;
          const principle = source?.principleId
            ? principles?.find((p) => p.id === source.principleId && p.text === source.rationale)
            : undefined;
          if (source?.principleId && !principle) {
            throw new Error(
              language === 'zh'
                ? '原则已变更，请从沉淀重新打开。'
                : 'The principle changed. Reopen it from Insights.',
            );
          }
          const created = await createProgress(
            text,
            linkedIds(data),
            String(data.get('first') ?? ''),
            String(data.get('newLink') ?? ''),
            principle,
          );
          home('progress', created.id);
        }
      } else {
        const noteTag = String(data.get('noteTag') ?? '');
        const noteKind =
          noteTag === 'obstacle'
            ? 'obstacle'
            : noteTag === 'advance' || noteTag === 'effective'
              ? 'advance'
              : undefined;
        const effective = noteTag ? noteTag === 'effective' : undefined;
        const saved = await updateProgress(editor.item, {
          kind: 'edit',
          id: editor.event.id,
          text,
          noteKind,
          effective,
        });
        savedNote = saved.notes.find((note) => note.id === editor.event.id);
      }
    });
    return ok && (savedNote ?? true);
  };
  const reflectProgressNote = (target: Progress, note: ProgressNote) => {
    onReflectInPast?.({
      actionId: target.id,
      practiceRecordId: note.id,
      actionTitle: target.title,
      result: note.content,
      occurredOn: localDate(new Date(note.createdAt)),
      nextStep: target.endedAt === undefined ? 'continue' : 'end',
    });
  };
  const reflectStoredNote = async (target: Progress, note: ProgressNote) => {
    // The open menu may still show a note that was edited in another window.
    const current = await run(async () => {
      const { state } = await readFutureSnapshot();
      const stored = progressView(state).items.find((row) => row.id === target.id);
      if (
        stored?.updatedAt !== target.updatedAt ||
        !stored.notes.some((row) => row.id === note.id && row.content === note.content)
      )
        throw new Error(c.progressChanged);
    });
    if (current) reflectProgressNote(target, note);
    return current;
  };
  const closePanel = () => {
    if (!busy) {
      setPanel(null);
      setNotice('');
    }
  };
  const openLinks = (target: LinkTarget) => {
    setNotice('');
    setPanel(target);
  };
  const saveLinks = async (data: FormData) => {
    if (!panel || panel === 'more') return;
    const ids = linkedIds(data);
    const title = String(data.get('newLink') ?? '');
    if (
      await run(() =>
        panel.kind === 'direction'
          ? setDirectionProgress(panel.id, ids, panel.revision, title)
          : setProgressDirections(panel.item, ids, title),
      )
    ) {
      // The opener may still be disabled while the dialog unmounts.
      focus.stay('links');
      setPanel(null);
    }
  };
  const finishOption = async (task: () => Promise<unknown>, tab: typeof view, focus?: string) => {
    if (await run(task)) {
      const origin = stack.at(-2);
      if (origin && origin.kind !== 'history') {
        setPanel(null);
        back();
      } else home(tab, focus);
    }
  };
  const management = panel === 'more' && (
    <>
      {selected && (
        <DirectionOptions
          language={language}
          busy={busy}
          sources={sources(selected)}
          edit={() => open({ kind: 'direction', direction: selected })}
          remove={() => {
            setPanel(null);
            setConfirmDelete({ kind: 'direction', direction: selected });
          }}
        />
      )}
      {item && (
        <ProgressOptions
          item={item}
          language={language}
          busy={busy}
          hasUnsentDraft={!!drafts.get(item.id)?.trim()}
          onRename={() => open({ kind: 'progress', item })}
          onToggleEnded={() =>
            void finishOption(
              () =>
                updateProgress(item, {
                  kind: item.endedAt === undefined ? 'end' : 'restore',
                }),
              'progress',
              item.id,
            )
          }
          onRemove={() => {
            setPanel(null);
            setConfirmDelete({ kind: 'progress', item });
          }}
        />
      )}
      {notice && <p role="alert">{notice}</p>}
    </>
  );
  const showDirections = !screen && view === 'direction';
  const empty = !screen && !(showDirections ? state.directions : progress).length;
  const create = (
    <button
      className={empty ? 'future-cta' : 'future-icon'}
      disabled={!ready || busy}
      aria-label={showDirections ? c.create : c.newAction}
      aria-haspopup="dialog"
      title={showDirections ? c.newDirection : c.newAction}
      onClick={() => (showDirections ? open({ kind: 'direction' }) : open({ kind: 'progress' }))}
    >
      {empty ? showDirections ? c.create : c.newAction : <Plus size={23} aria-hidden="true" />}
    </button>
  );
  const closeRequest = useFutureBack(
    page,
    !protectedVault && !!(screen || editor || panel || confirmDelete),
    () => {
      if (screen && !busy) back();
    },
  );

  if (protectedVault)
    return (
      <section className="future-page">
        <p role="status">{c.locked}</p>
      </section>
    );
  return (
    <FutureCloseProvider value={closeRequest}>
      <section
        className="future-page"
        aria-label={c.heading}
        ref={page}
        onClickCapture={focusDialogTrigger}
      >
        <header className="future-header">
          {screen ? (
            <FutureDetailNav
              previous={stack.at(-2)?.kind ?? view}
              language={language}
              busy={busy}
              onBack={back}
              manageLabel={selected ? c.manageDirection : item ? c.manageProgress : undefined}
              onManage={(expanded) => {
                setNotice('');
                setPanel(expanded ? 'more' : null);
              }}
            >
              {management}
            </FutureDetailNav>
          ) : (
            <>
              <SilkSegmentedTabs<'direction' | 'progress'>
                label={c.heading}
                tabs={[
                  { id: 'direction', label: c.title },
                  { id: 'progress', label: c.progress },
                ]}
                value={view}
                onChange={(tab) => {
                  setView(tab);
                  setNotice('');
                }}
              />
              <div className="future-tools">
                {showDirections && !empty && (
                  <DirectionFilterControl language={language} value={filter} onChange={setFilter} />
                )}
                {!showDirections && (
                  <button
                    data-focus="history"
                    className="future-icon"
                    aria-label={c.historyTitle}
                    title={c.historyTitle}
                    onClick={() => push({ kind: 'history' }, 'history')}
                  >
                    <History size={20} aria-hidden="true" />
                  </button>
                )}
                {!empty && create}
              </div>
            </>
          )}
        </header>
        {!ready && <p role="status">{error || c.loading}</p>}
        {error && <button onClick={() => void refresh()}>{c.retry}</button>}
        {notice && !editor && !panel && !confirmDelete && !item && <p role="alert">{notice}</p>}
        {showDirections && (
          <DirectionList
            directions={state.directions}
            language={language}
            filter={filter}
            clearFilter={() => setFilter('all')}
            busy={busy}
            changeStatus={(id, status) => {
              if (filter !== 'all')
                page.current
                  ?.querySelector<HTMLSelectElement>('.future-filter select')
                  ?.focus({ preventScroll: true });
              void run(() => setDirectionStatus(id, status));
            }}
            open={(id) => push({ kind: 'direction', id }, id)}
          />
        )}
        {!screen && !showDirections && (
          <section className="future-list" aria-label={c.progress}>
            {progress.map((d) => (
              <ProgressCard
                key={d.id}
                item={d}
                draftLabel={hasDraft(d.id) ? (language === 'zh' ? '草稿' : 'Draft') : undefined}
                open={() => push({ kind: 'action', id: d.id }, d.id)}
              />
            ))}
          </section>
        )}
        {screen?.kind === 'history' && (
          <ActionHistory
            history={history}
            earlier={earlier}
            directions={state.directions}
            language={language}
            open={(p) => push({ kind: 'action', id: p.id }, p.id)}
          />
        )}
        {ready && empty && (
          <div className="future-empty">
            <FutureOrbit direction={showDirections} />
            <h2>{showDirections ? c.empty : c.noStep}</h2>
            {create}
          </div>
        )}
        {screen && 'id' in screen && !validDetail && !busy && <p role="status">{c.changed}</p>}
        {selected && screen?.kind === 'direction' && (
          <DirectionDetails
            direction={selected}
            items={related}
            show={(id) => push({ kind: 'action', id }, id)}
            linkProgress={() =>
              openLinks({
                kind: 'direction',
                id: selected.id,
                revision: state.revision,
                selected: related.map((p) => p.id),
              })
            }
            visibility={() => {
              setNotice('');
              void run(() => changeVisibility(selected));
            }}
            changeStatus={(id, status) => void run(() => setDirectionStatus(id, status))}
            busy={busy}
            language={language}
          />
        )}
        {item && (
          <ProgressDetails
            key={item.id}
            item={item}
            principleSources={item.principleIds?.map((id) => {
              const p = principles?.find((row) => row.id === id);
              return p ? (
                <div key={id}>
                  {sources({ sourcePrincipleId: id, sourceEntryIds: p.derivedFromEntryIds })}
                </div>
              ) : null;
            })}
            directions={directions.filter((d) => item.directionIds.includes(d.id))}
            language={language}
            busy={busy}
            text={drafts.get(draftKey) ?? ''}
            setText={writeDraft}
            showDirection={(id) => push({ kind: 'direction', id }, id)}
            linkDirections={() => openLinks({ kind: 'progress', item })}
            clearNotice={() => setNotice('')}
            notice={editor || panel || confirmDelete ? '' : notice}
            draftError={draftError}
            retryDraft={retryDraft}
            editNote={(event) => open({ kind: 'note', item, event })}
            visibility={() => {
              setNotice('');
              void run(() => changeVisibility(item));
            }}
            onReflectNote={onReflectInPast ? reflectStoredNote : undefined}
            send={(text) => run(() => updateProgress(item, { kind: 'append', text }))}
          />
        )}
        {panel && panel !== 'more' && (
          <LinkEditor
            target={panel}
            choices={panel.kind === 'direction' ? ordered : directions}
            language={language}
            busy={busy}
            notice={notice}
            close={closePanel}
            submit={saveLinks}
          />
        )}
        <FutureConfirmModal
          open={!!confirmDelete}
          message={
            confirmDelete?.kind === 'direction'
              ? c.deleteConfirm.replace('{title}', () => confirmDelete.direction.title)
              : c.deleteProgress.replace('{title}', () => confirmDelete?.item.title ?? '')
          }
          notice={notice}
          busy={busy}
          language={language}
          onCancel={() => {
            focus.stay('management');
            setConfirmDelete(null);
            setNotice('');
          }}
          onConfirm={() => {
            if (!confirmDelete) return;
            if (confirmDelete.kind === 'direction') {
              void finishOption(async () => {
                await deleteDirection(
                  confirmDelete.direction.id,
                  confirmDelete.direction.updatedAt,
                );
                setConfirmDelete(null);
              }, 'direction');
            } else {
              void finishOption(async () => {
                await deleteProgress(confirmDelete.item);
                writeDraft('');
                setConfirmDelete(null);
              }, 'progress');
            }
          }}
        />
        {editor && (
          <FutureEditor
            key={editor.kind}
            editor={editor}
            choices={editor.kind === 'direction' ? ordered : directions}
            language={language}
            busy={busy}
            notice={notice}
            onReflectNote={onReflectInPast ? reflectProgressNote : undefined}
            flushComposeDraft={flushComposeDraft}
            submit={submit}
            close={() => {
              setEditor(null);
              setNotice('');
            }}
          />
        )}
      </section>
    </FutureCloseProvider>
  );
}
