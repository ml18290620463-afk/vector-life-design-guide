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
  FutureModal,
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
  const manageLabel = selected ? c.manageDirection : c.manageProgress;
  const draftKey = item?.id ?? '';
  const { drafts, writeDraft, draftError, retryDraft, flushComposeDraft } = useProgressComposeDraft(
    draftKey,
    protectedVault,
  );
  const focus = useFutureFocus(page, ready && !editor && !panel && !busy);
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
  const sources = (d: Direction) => {
    const principle = principles?.find((p) => p.id === d.sourcePrincipleId);
    const originals = entries.filter(
      (entry) =>
        !entry.isLocked &&
        d.sourceEntryIds?.includes(entry.id) &&
        !(entry.unlockAt && entry.unlockAt > Date.now()),
    );
    if (!principle && !originals.length) return null;
    return (
      <div className="future-source">
        {principle && (
          <span>
            {c.sourcePrinciple} · {principle.text}
          </span>
        )}
        {originals.map((entry) => (
          <button
            disabled={busy}
            key={entry.id}
            onClick={() => {
              setPanel(null);
              onSelectEntry(entry);
            }}
          >
            {c.original} · {new Date(entry.createdAt).toLocaleDateString(language)}
          </button>
        ))}
      </div>
    );
  };
  const [notice, setNotice] = useState('');
  const saving = useRef(false);
  const handoff = useRef('');
  useEffect(() => {
    if (!initialActionContext || handoff.current === JSON.stringify(initialActionContext)) return;
    handoff.current = JSON.stringify(initialActionContext);
    setEditor({ kind: 'direction', context: initialActionContext });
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
      setNotice(cause instanceof Error ? cause.message : c.failed);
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
          const created = await createProgress(
            text,
            linkedIds(data),
            String(data.get('first') ?? ''),
            String(data.get('newLink') ?? ''),
          );
          home('progress', created.id);
        }
      } else {
        const noteTag = String(data.get('noteTag') ?? '');
        if (!noteTag && text === editor.event.content) {
          // An unchanged reflection still needs to match the stored version.
          const { state } = await readFutureSnapshot();
          const current = progressView(state).items.find((row) => row.id === editor.item.id);
          savedNote = current?.notes.find((row) => row.id === editor.event.id);
          if (!savedNote || current?.updatedAt !== editor.item.updatedAt)
            throw new Error(
              language === 'zh'
                ? '推进已变更，请重新打开'
                : 'This progress changed. Reopen it to check the latest update.',
            );
          return;
        }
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
  const reflectProgressNote = (target: Progress, targetNote?: ProgressNote) => {
    if (!onReflectInPast) return;
    setPanel(null);
    const chosen = targetNote ?? target.notes[0];
    onReflectInPast({
      actionId: target.id,
      practiceRecordId: chosen?.id ?? target.id,
      actionTitle: target.title,
      result: chosen?.content ?? target.title,
      occurredOn: localDate(new Date(chosen?.createdAt ?? lastActivity(target))),
      nextStep: target.endedAt === undefined ? 'continue' : 'end',
    });
  };
  const closePanel = () => {
    if (!busy) {
      setPanel(null);
      setNotice('');
    }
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
    )
      setPanel(null);
  };
  const finishOption = async (task: () => Promise<unknown>, tab: typeof view, focus?: string) => {
    if (await run(task)) {
      home(tab, focus);
    }
  };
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
              manageLabel={validDetail ? manageLabel : undefined}
              onManage={() => setPanel('more')}
            />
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
            <FutureOrbit />
            <h2>{showDirections ? c.empty : c.noStep}</h2>
            <p>{showDirections ? c.subtitle : c.progressHint}</p>
            {create}
          </div>
        )}
        {screen && 'id' in screen && !validDetail && !busy && <p role="status">{c.changed}</p>}
        {selected && screen?.kind === 'direction' && (
          <DirectionDetails
            direction={selected}
            items={related}
            show={(id) => push({ kind: 'action', id }, id)}
            manage={() =>
              setPanel({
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
            edit={() => open({ kind: 'direction', direction: selected })}
          />
        )}
        {item && (
          <ProgressDetails
            key={item.id}
            item={item}
            directions={directions.filter((d) => item.directionIds.includes(d.id))}
            language={language}
            busy={busy}
            text={drafts.get(draftKey) ?? ''}
            setText={writeDraft}
            showDirection={(id) => push({ kind: 'direction', id }, id)}
            notice={editor || panel || confirmDelete ? '' : notice}
            draftError={draftError}
            retryDraft={retryDraft}
            editNote={(event) => open({ kind: 'note', item, event })}
            visibility={() => {
              setNotice('');
              void run(() => changeVisibility(item));
            }}
            onReflectNote={onReflectInPast ? (note) => reflectProgressNote(item, note) : undefined}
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
        {panel === 'more' && (
          <FutureModal
            open
            title={manageLabel}
            className="future-editor-modal future-menu"
            onClose={closePanel}
          >
            <div className="future-options">
              <p className="future-excerpt">{validDetail?.title}</p>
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
                  onLinkDirections={() => setPanel({ kind: 'progress', item })}
                  onReflect={onReflectInPast ? () => reflectProgressNote(item) : undefined}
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
              <button data-cancel disabled={busy} onClick={closePanel}>
                {c.cancel}
              </button>
            </div>
          </FutureModal>
        )}
        <FutureConfirmModal
          open={!!confirmDelete}
          message={confirmDelete?.kind === 'direction' ? c.deleteConfirm : c.deleteProgress}
          notice={notice}
          busy={busy}
          language={language}
          onCancel={() => setConfirmDelete(null)}
          onConfirm={() => {
            if (!confirmDelete) return;
            if (confirmDelete.kind === 'direction') {
              void finishOption(async () => {
                await deleteDirection(confirmDelete.direction.id);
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
