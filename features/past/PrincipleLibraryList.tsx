import React, { useCallback, useState } from 'react';
import { ArrowUpRight, ChevronDown, Ellipsis, Pencil, Trash2 } from 'lucide-react';
import { PrincipleTargetPicker } from './PrincipleTargetPicker';
import { PastActionDialog } from '../../components/PastActionDialog';
import { AIVisibleIcon } from '../../components/PrivateVisibilityIcon';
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
    setEditingPrincipleId,
    setEditingPrincipleText,
    busy,
    setSaveError,
    setDeletingId,
    runMutation,
    visiblePrinciples,
    years,
  } = model;
  const [activeId, setActiveId] = useState<string | null>(null);
  const active = visiblePrinciples.find((p) => p.id === activeId);
  const zh = language === 'zh';
  const [picking, setPicking] = useState(false);
  const [direct, setDirect] = useState(false);
  const [notice, setNotice] = useState<{ id: string; message: string }>();
  const moreRef = React.useRef<HTMLButtonElement>(null);
  React.useLayoutEffect(() => {
    if (notice) moreRef.current?.focus({ preventScroll: true });
  }, [notice]);
  const openNew = useCallback(() => {
    if (!active || !onOpenFutureAction) return;
    setActiveId(null);
    setPicking(false);
    setDirect(false);
    onOpenFutureAction({
      principleId: active.id,
      sourceEntryId: active.derivedFromEntryIds?.[0],
      evidenceEntryIds: active.derivedFromEntryIds,
      rationale: active.text,
    });
  }, [active, onOpenFutureAction]);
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
              const { id, text, aiVisibility, application } = principle;
              const notes = [
                [zh ? '适用时刻' : 'When', application?.trigger],
                [zh ? '具体做法' : 'Action', application?.action],
                [zh ? '例外情况' : 'Exceptions', application?.exception],
              ].filter(([, value]) => value?.trim());
              const detail = notes.length > 0 && (
                <dl>
                  {notes.map(([key, value]) => (
                    <div key={key}>
                      <dt>{key}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              );
              return (
                <article key={id} className="principle-reading__item">
                  <div className="principle-reading__row">
                    <p className="principle-reading__text">{text}</p>
                    <div className="principle-reading__row-trailing">
                      {aiVisibility === 'allowed' && (
                        <span className="principle-reading__privacy">
                          <AIVisibleIcon label={zh ? 'AI 可见' : 'Visible to AI'} />
                        </span>
                      )}
                      <button
                        type="button"
                        aria-label={zh ? `更多操作：${text}` : `More actions: ${text}`}
                        aria-haspopup="dialog"
                        className="principle-reading__more"
                        ref={notice?.id === id ? moreRef : undefined}
                        disabled={busy}
                        onClick={() => {
                          setSaveError('');
                          setActiveId(id);
                        }}
                      >
                        <Ellipsis size={20} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  {onOpenFutureAction && id === model.freshId && (
                    <button
                      type="button"
                      className="principle-next"
                      disabled={busy}
                      aria-haspopup="dialog"
                      onClick={() => {
                        setNotice(undefined);
                        setDirect(true);
                        setActiveId(id);
                        setPicking(true);
                      }}
                    >
                      {zh ? '带到未来' : 'Bring to Future'} <ArrowUpRight size={16} aria-hidden />
                    </button>
                  )}
                  {notice?.id === id && (
                    <p role="status" className="principle-saved">
                      {notice.message}
                    </p>
                  )}
                  {detail && (
                    <div className="principle-reading__actions">
                      {displayFirst ? (
                        <details>
                          <summary>
                            <span className="principle-reading__toggle">
                              {zh ? '补充说明' : 'Details'}
                              <ChevronDown size={14} aria-hidden="true" />
                            </span>
                          </summary>
                          {detail}
                        </details>
                      ) : (
                        detail
                      )}
                    </div>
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
          onClose={() => {
            setPicking(false);
            if (direct) setActiveId(null);
            setDirect(false);
          }}
          onSaved={(message) => {
            setNotice({ id: active.id, message });
            model.setFreshId(undefined);
            setDirect(false);
            setPicking(false);
            setActiveId(null);
          }}
        />
      )}
      {active && !picking && (
        <PastActionDialog
          title={zh ? '原则操作' : 'Principle actions'}
          className="principle-reading-actions"
          busy={busy}
          onCancel={() => setActiveId(null)}
        >
          <p>{active.text}</p>
          <time dateTime={String(active.year)}>
            {zh ? `形成于 ${active.year}` : `Formed in ${active.year}`}
          </time>
          <div className="principle-reading-actions__options">
            <button
              type="button"
              disabled={busy}
              aria-label={zh ? `编辑原则：${active.text}` : `Edit principle: ${active.text}`}
              onClick={() => {
                setActiveId(null);
                setEditingPrincipleId(active.id);
                setEditingPrincipleText(active.text);
                setAnnotation(active.application ?? { trigger: '', action: '' });
                if (!displayFirst) setSelectedSection('extract');
                setManagementOpen(true);
                onManagementChange?.(true);
              }}
            >
              <Pencil size={17} aria-hidden="true" />
              {zh ? '编辑原则' : 'Edit principle'}
            </button>
            {onOpenFutureAction && (
              <button
                type="button"
                disabled={busy}
                aria-label={zh ? `带到未来：${active.text}` : `Bring to Future: ${active.text}`}
                onClick={() => {
                  setNotice(undefined);
                  setPicking(true);
                }}
              >
                <ArrowUpRight size={17} aria-hidden="true" />
                {zh ? '带到未来' : 'Bring to Future'}
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              className="principle-remove"
              aria-label={zh ? `删除原则：${active.text}` : `Delete principle: ${active.text}`}
              onClick={() => {
                setActiveId(null);
                setDeletingId(active.id);
              }}
            >
              <Trash2 size={17} aria-hidden="true" />
              {zh ? '删除原则' : 'Delete principle'}
            </button>
          </div>
          <div className="past-action-dialog__actions">
            <button type="button" data-cancel disabled={busy} onClick={() => setActiveId(null)}>
              {zh ? '取消' : 'Cancel'}
            </button>
          </div>
        </PastActionDialog>
      )}
    </div>
  );
}
