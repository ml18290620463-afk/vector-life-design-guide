import React, { useState } from 'react';
import { ArrowUpRight, ChevronRight, Ellipsis, Pencil, Trash2 } from 'lucide-react';
import SourceReader from './SourceReader';
import { revisionLineage } from '../../services/principleRevision';
import type { Principle } from '../../types';
import { PrincipleBody } from './PrincipleBody';
import { PrincipleTargetPicker } from './PrincipleTargetPicker';
import { PastActionDialog } from '../../components/PastActionDialog';

import type { useArchivePrinciples } from './useArchivePrinciples';

export function PrincipleLibraryList({
  model,
}: {
  model: ReturnType<typeof useArchivePrinciples>;
}) {
  const {
    onOpenFutureAction,
    language,
    t,
    displayFirst,
    onManagementChange,
    emptyReason,
    setAnnotation,
    selectedSection,
    setSelectedSection,
    managementOpen,
    setManagementOpen,
    setEditingPrinciple,
    setEditingPrincipleText,
    busy,
    setSaveError,
    setPendingDeletion,

    visiblePrinciples,
    years,
  } = model;
  const { activeId, setActiveId, lastSavedId, setLastSavedId } = model;
  const [savedHighlightId, setSavedHighlightId] = useState<string | null>(null);
  const savedItemRefs = React.useRef<Map<string, HTMLButtonElement>>(new Map());
  React.useLayoutEffect(() => {
    if (!lastSavedId || managementOpen) return;
    const match = visiblePrinciples.find(
      (p) =>
        p.id === lastSavedId ||
        (p.supersedesPrincipleId &&
          revisionLineage(model.principles, p.id).some((old) => old.id === lastSavedId)),
    );
    if (!match) return;
    setSavedHighlightId(match.id);
    const frame = requestAnimationFrame(() => {
      setLastSavedId(null);
      const button = savedItemRefs.current.get(match.id);
      button?.closest('article')?.scrollIntoView({ block: 'center', behavior: 'auto' });
      button?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [lastSavedId, managementOpen, visiblePrinciples, model.principles, setLastSavedId]);
  const active = activeId
    ? visiblePrinciples.find(
        (p) =>
          p.id === activeId ||
          (p.supersedesPrincipleId &&
            revisionLineage(model.principles, p.id).some((old) => old.id === activeId)),
      )
    : undefined;
  const [sourceId, showSource] = useState<string>();
  const originals = model.sources.filter((e) => active?.derivedFromEntryIds?.includes(e.id));
  const source = originals.find((e) => e.id === sourceId);
  React.useEffect(() => {
    if (!active) showSource(undefined);
  }, [active]);
  const versions = active?.supersedesPrincipleId
    ? revisionLineage(model.principles, active.id)
    : [];
  const edit = (item: Principle, prior?: Principle) => {
    setEditingPrinciple(item);
    setEditingPrincipleText((prior ?? item).text);
    setAnnotation((prior ?? item).application ?? { trigger: '', action: '' });
    if (prior) model.setVisibilityOverride('private');
    if (!displayFirst) setSelectedSection('extract');
    setManagementOpen(true);
    onManagementChange?.(true);
  };
  const zh = language === 'zh';
  const [picking, setPicking] = useState(false);
  const [notice, setNotice] = useState<{ id: string; message: string }>();
  const moreRef = React.useRef<HTMLButtonElement>(null);
  React.useLayoutEffect(() => {
    if (notice) moreRef.current?.focus({ preventScroll: true });
  }, [notice]);
  const openNew = (target: 'progress' | 'direction') => {
    if (!active || !onOpenFutureAction) return;
    setActiveId(null);
    setPicking(false);
    onOpenFutureAction({
      target,
      principleId: active.id,
      sourceEntryId: active.derivedFromEntryIds?.[0],
      evidenceEntryIds: active.derivedFromEntryIds,
      rationale: active.text,
    });
  };
  if (displayFirst ? managementOpen : selectedSection === 'extract') return null;
  if (displayFirst && !visiblePrinciples.length && !emptyReason) return null;

  if (!visiblePrinciples.length)
    return (
      <div className="principles-library__empty flex flex-col items-center justify-center py-12">
        <p className="principles-library__empty-copy">
          {emptyReason === 'source-deletion'
            ? zh
              ? '关联经历及其原则已删除。'
              : 'The related entries and their principles were deleted.'
            : t.noPrinciples}
        </p>
      </div>
    );

  return (
    <div className="mobile-principles-view__list principle-reading">
      {years.map((year) => (
        <section key={year} className="principle-reading__year">
          {(!displayFirst || years.length > 1) && (
            <h3 className="ds-meta">{t.formedThrough.replace('{year}', String(year))}</h3>
          )}
          {visiblePrinciples
            .filter((p) => p.year === year)
            .sort((a, b) => b.createdAt - a.createdAt)
            .map((principle) => {
              const { id, text } = principle;
              return (
                <article
                  key={id}
                  data-principle-id={id}
                  data-just-saved={savedHighlightId === id ? 'true' : undefined}
                  className="principle-reading__item"
                >
                  <div className="principle-reading__row">
                    <button
                      type="button"
                      disabled={busy}
                      onBlur={() => setSavedHighlightId(null)}
                      className="principle-reading__text"
                      aria-haspopup="dialog"
                      aria-label={zh ? '原则详情：' + text : 'Principle details: ' + text}
                      ref={(node) => {
                        if (node) savedItemRefs.current.set(id, node);
                        else savedItemRefs.current.delete(id);
                        if (notice?.id === id) moreRef.current = node;
                      }}
                      onClick={() => {
                        setSaveError('');
                        setSavedHighlightId(null);
                        setActiveId(id);
                      }}
                    >
                      {text}
                    </button>
                  </div>
                  {notice?.id === id && (
                    <p role="status" className="principle-saved">
                      {notice.message}
                    </p>
                  )}
                </article>
              );
            })}
        </section>
      ))}
      {active && picking && (
        <PrincipleTargetPicker
          zh={zh}
          principle={active}
          onNew={openNew}
          onClose={() => setPicking(false)}
          onSaved={(message) => {
            setNotice({ id: active.id, message });
            setPicking(false);
            setActiveId(null);
          }}
        />
      )}
      {source && (
        <SourceReader entry={source} language={language} close={() => showSource(undefined)} />
      )}
      {active && !picking && !source && (
        <PastActionDialog
          title={zh ? '原则详情' : 'Principle details'}
          className="principle-reading-actions"
          busy={busy}
          onCancel={() => setActiveId(null)}
        >
          <PrincipleBody principle={active} language={language} />
          <time dateTime={String(active.year)}>
            {zh ? `形成于 ${active.year}` : `Formed in ${active.year}`}
          </time>
          {versions.length > 1 && (
            <details className="principle-versions">
              <summary>{zh ? '历史版本' : 'Version history'}</summary>
              {versions.slice(1).map((previous, index) => {
                const changed = versions[index].revisionKind === 'evolution';
                return (
                  <section key={previous.id}>
                    <time>
                      {new Date(previous.createdAt).toLocaleDateString(zh ? 'zh-CN' : 'en-US')} ·{' '}
                      {changed
                        ? zh
                          ? '变化前'
                          : 'Before change'
                        : zh
                          ? '修正前'
                          : 'Before correction'}
                    </time>
                    <p>{previous.text}</p>
                    <button type="button" disabled={busy} onClick={() => edit(active, previous)}>
                      {zh ? '用此版本编辑' : 'Edit from this version'}
                    </button>
                  </section>
                );
              })}
            </details>
          )}
          <div className="principle-reading-actions__options principle-tools">
            <button
              type="button"
              disabled={busy}
              aria-label={zh ? `编辑原则：${active.text}` : `Edit principle: ${active.text}`}
              onClick={() => edit(active)}
            >
              <Pencil size={17} aria-hidden="true" />
              {zh ? '编辑' : 'Edit'}
            </button>
            <button type="button" data-cancel disabled={busy} onClick={() => setActiveId(null)}>
              {zh ? '关闭' : 'Close'}
            </button>
            <details className="principle-more">
              <summary aria-label={zh ? '更多操作' : 'More actions'}>
                <Ellipsis size={20} />
              </summary>
              <label className="principle-writing__visibility">
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={active.aiVisibility === 'allowed'}
                  onChange={(event) => {
                    const aiVisibility = event.target.checked ? 'allowed' : 'private';
                    void model.runMutation(() =>
                      model.onUpdatePrinciple({
                        ...active,
                        aiVisibility,
                        aiConsentAt: Math.max(Date.now(), (active.aiConsentAt ?? 0) + 1),
                      }),
                    );
                  }}
                />
                {zh ? '允许分身参考' : 'Allow Avatar reference'}
              </label>
              {model.saveError && <p role="alert">{model.saveError}</p>}
              {originals.map((entry) => (
                <button type="button" key={entry.id} onClick={() => showSource(entry.id)}>
                  {zh ? '原记录' : 'Original entry'} ·{' '}
                  {new Date(entry.createdAt).toLocaleDateString(language)}
                </button>
              ))}
              {onOpenFutureAction && (
                <button
                  type="button"
                  className="principle-bring"
                  disabled={busy}
                  aria-label={zh ? `带到未来：${active.text}` : `Bring to Future: ${active.text}`}
                  onClick={() => {
                    setNotice(undefined);
                    setPicking(true);
                  }}
                >
                  <ArrowUpRight size={17} aria-hidden="true" />
                  {zh ? '带到未来' : 'Bring to Future'}
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                className="principle-remove"
                aria-label={zh ? `删除原则：${active.text}` : `Delete principle: ${active.text}`}
                onClick={() => {
                  setActiveId(null);
                  setPendingDeletion(active);
                }}
              >
                <Trash2 size={17} aria-hidden="true" />
                {zh ? '删除原则' : 'Delete principle'}
              </button>
            </details>
          </div>
        </PastActionDialog>
      )}
    </div>
  );
}
