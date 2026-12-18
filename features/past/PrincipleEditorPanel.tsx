import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronUp, Plus, Link2 } from 'lucide-react';
import { splitEntryContent } from '../../lib/entryContent';
import type { useArchivePrinciples } from './useArchivePrinciples';

export function PrincipleEditorPanel({
  model,
}: {
  model: ReturnType<typeof useArchivePrinciples>;
}) {
  const {
    language,
    t,
    onAddPrinciple,
    onUpdatePrinciple,
    onRevisePrinciple,
    displayFirst,
    practiceReflectionContext,
    setNewPrincipleText,
    annotationOpen,
    setAnnotationOpen,
    annotation,
    setAnnotation,
    selectedSection,
    managementOpen,
    setEditingPrincipleText,
    revisionKind,
    setRevisionKind,
    busy,
    editorTextareaRef,
    runMutation,
    closeManagement,
    requestCloseManagement,
    visibility,
    setVisibilityOverride,
    editingPrinciple,
    editorText,
    editorOverLimit,
    sources,
    sourceId,
    setSourceId,
  } = model;
  const detailsToggle = useRef<HTMLButtonElement>(null);
  const sourceAccessId = useId();
  const zh = language === 'zh';
  const fields = [
    ['trigger', zh ? '适用时刻' : 'When', zh ? '什么时候用得上？' : 'When would this help?'],
    ['action', zh ? '具体做法' : 'Action', zh ? '先做哪一步？' : 'What’s the first step?'],
    [
      'exception',
      zh ? '例外情况' : 'Exceptions',
      zh ? '什么时候可以例外？' : 'When would you make an exception?',
    ],
  ] as const;
  const [selectedNote, setSelectedNote] = useState(() =>
    Math.max(
      0,
      fields.findIndex(([key]) => annotation[key]?.trim()),
    ),
  );
  const [noteKey, noteLabel, notePrompt] = fields[selectedNote];
  const open = managementOpen && (displayFirst || selectedSection === 'extract');
  useLayoutEffect(() => {
    const field = editorTextareaRef.current;
    if (!open || !field || window.CSS?.supports?.('field-sizing', 'content')) return;
    const resize = () => {
      field
        .closest('.principle-writing')
        ?.querySelectorAll('textarea')
        .forEach((input) => {
          input.style.height = 'auto';
          input.style.height = `${input.scrollHeight}px`;
        });
    };
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [editorText, editorTextareaRef, open, annotationOpen, annotation, noteKey]);
  if (!open) return null;
  const hasNotes = Boolean(
    annotation.trigger.trim() || annotation.action.trim() || annotation.exception?.trim(),
  );
  const wordingChanged = editingPrinciple && editorText.trim() !== editingPrinciple.text.trim();
  const save = () => {
    if (!editorText.trim() || editorOverLimit) return;
    void runMutation(async () => {
      const application = hasNotes || editingPrinciple?.application ? annotation : undefined;
      if (editingPrinciple) {
        const consent = {
          aiVisibility: visibility,
          aiConsentAt:
            visibility === editingPrinciple.aiVisibility && editingPrinciple.aiConsentAt
              ? editingPrinciple.aiConsentAt
              : Math.max(Date.now(), (editingPrinciple.aiConsentAt ?? 0) + 1),
        };
        if (wordingChanged && onRevisePrinciple) {
          await onRevisePrinciple(editingPrinciple, editorText.trim(), revisionKind, {
            ...consent,
            application,
          });
        } else {
          await onUpdatePrinciple({
            ...editingPrinciple,
            text: editorText.trim(),
            application,
            ...consent,
          });
        }
      } else {
        await onAddPrinciple(
          editorText.trim(),
          new Date().getFullYear(),
          false,
          sources.some((e) => e.id === sourceId) ? [sourceId] : undefined,
          application,
          undefined,
          [],
          practiceReflectionContext ? [practiceReflectionContext.practiceRecordId] : [],
          visibility,
        );
      }
    }, closeManagement);
  };

  const onNoteKeyDown = (event: React.KeyboardEvent) => {
    if (
      annotationOpen &&
      event.key === 'Escape' &&
      !event.nativeEvent.isComposing &&
      event.nativeEvent.keyCode !== 229
    ) {
      event.preventDefault();
      setAnnotationOpen(false);
      detailsToggle.current?.focus();
    }
  };
  const source = sources.find((entry) => entry.id === sourceId);
  const hasSource = editingPrinciple
    ? Boolean(
        editingPrinciple.derivedFromEntryIds?.length ||
        editingPrinciple.derivedFromPracticeIds?.length ||
        editingPrinciple.sourcePatternIds?.length,
      )
    : Boolean(source || practiceReflectionContext);
  const showSourceAccess = visibility === 'allowed' && hasSource;
  const sourceLabel =
    source &&
    (
      splitEntryContent(source.content).body ||
      source.title ||
      new Date(source.createdAt).toLocaleDateString(language)
    ).slice(0, 32);
  return (
    <div className="principle-writing">
      <header className="principle-writing__heading">
        <button
          type="button"
          className="principle-writing__back"
          aria-label={zh ? '返回' : 'Back'}
          disabled={busy}
          onClick={requestCloseManagement}
        >
          <ArrowLeft size={20} strokeWidth={1.65} aria-hidden="true" />
        </button>
        <h2>
          {editingPrinciple
            ? zh
              ? '编辑原则'
              : 'Edit principle'
            : zh
              ? '写下原则'
              : 'Write a principle'}
        </h2>
        <button
          type="button"
          className="principle-writing__save"
          onClick={save}
          disabled={busy || !editorText.trim() || editorOverLimit}
        >
          {!displayFirst
            ? t.addPrinciple
            : editingPrinciple
              ? zh
                ? '保存修改'
                : 'Save changes'
              : zh
                ? '保存'
                : 'Save'}
        </button>
      </header>

      {!editingPrinciple && practiceReflectionContext && (
        <p className="principle-writing__context">
          {zh ? '来自推进' : 'From'} · {practiceReflectionContext.actionTitle}
        </p>
      )}
      <div className="principle-writing__passage">
        <label htmlFor="archive-principle-text" className="sr-only">
          {zh ? '这一条' : 'Principle'}
        </label>
        <textarea
          disabled={busy}
          id="archive-principle-text"
          className="principle-writing__text"
          ref={editorTextareaRef}
          autoFocus
          rows={2}
          value={editorText}
          onChange={(e) => {
            if (editingPrinciple) setEditingPrincipleText(e.target.value);
            else setNewPrincipleText(e.target.value);
          }}
          onKeyDown={(e) => {
            if (
              e.key === 'Enter' &&
              (e.metaKey || e.ctrlKey) &&
              !e.nativeEvent.isComposing &&
              e.keyCode !== 229 &&
              !busy &&
              editorText.trim() &&
              !editorOverLimit
            ) {
              e.preventDefault();
              save();
            }
          }}
          aria-invalid={editorOverLimit}
          aria-describedby={editorText.length >= 100 ? 'principle-length' : undefined}
          aria-label={
            editingPrinciple
              ? zh
                ? `编辑原则：${editingPrinciple.text}`
                : `Edit principle: ${editingPrinciple.text}`
              : t.addPrinciple
          }
          placeholder={zh ? '下次遇到这样的事，我会……' : 'Next time this happens, I’ll…'}
        />
      </div>
      {editorText.length >= 100 && (
        <div id="principle-length" className="principle-writing__counter">
          <span>{t.charLimit.replace('{count}', String(editorText.length))}</span>
          {editorOverLimit && <span role="alert">{t.charLimitWarning}</span>}
        </div>
      )}
      {wordingChanged && (
        <fieldset disabled={busy} className="principle-writing__revision">
          <legend className="sr-only">{zh ? '修改类型' : 'Revision type'}</legend>
          <label>
            <input
              type="radio"
              name="principle-revision-kind"
              checked={revisionKind === 'correction'}
              onChange={() => setRevisionKind('correction')}
            />
            {zh ? '修正原话' : 'Correct the original'}
          </label>
          <label>
            <input
              type="radio"
              name="principle-revision-kind"
              checked={revisionKind === 'evolution'}
              onChange={() => setRevisionKind('evolution')}
            />
            {zh ? '记录新的变化' : 'Record a change'}
          </label>
        </fieldset>
      )}
      <div className="principle-writing__options">
        {annotationOpen && (
          <div id="principle-notes" className="principle-writing__notes">
            <div
              className="principle-writing__topics"
              role="group"
              aria-label={zh ? '补充内容' : 'Details'}
            >
              {fields.map(([key, label], index) => {
                const filled = Boolean(annotation[key]?.trim());
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={key === noteKey}
                    data-filled={filled || undefined}
                    disabled={busy}
                    onKeyDown={onNoteKeyDown}
                    onClick={() => setSelectedNote(index)}
                  >
                    {label}
                    {filled && <span className="sr-only">{zh ? '，已填写' : ', filled'}</span>}
                  </button>
                );
              })}
            </div>
            <div className="principle-writing__note-field">
              <textarea
                key={noteKey}
                onKeyDown={onNoteKeyDown}
                autoFocus
                aria-label={noteLabel}
                placeholder={notePrompt}
                rows={1}
                maxLength={240}
                disabled={busy}
                value={annotation[noteKey] ?? ''}
                onChange={(event) => {
                  const text = event.target.value;
                  setAnnotation((value) => ({ ...value, [noteKey]: text }));
                }}
              />
            </div>
          </div>
        )}
        <div className="principle-writing__tools">
          <button
            type="button"
            ref={detailsToggle}
            onKeyDown={onNoteKeyDown}
            aria-expanded={annotationOpen}
            aria-controls={annotationOpen ? 'principle-notes' : undefined}
            disabled={busy}
            onClick={() => setAnnotationOpen(!annotationOpen)}
          >
            {annotationOpen ? (
              <ChevronUp size={16} aria-hidden="true" />
            ) : hasNotes ? (
              <ChevronDown size={16} aria-hidden="true" />
            ) : (
              <Plus size={16} aria-hidden="true" />
            )}
            {zh ? '补充说明' : 'Details'}
          </button>
          {!editingPrinciple && sources.length > 0 && (
            <label className="principle-writing__source" data-linked={source ? true : undefined}>
              <Link2 size={16} aria-hidden="true" />
              <span aria-hidden="true" title={sourceLabel}>
                {sourceLabel || (zh ? '关联经历' : 'Link entry')}
              </span>
              <select
                aria-label={zh ? '来源记录' : 'Source record'}
                value={sourceId}
                disabled={busy}
                onChange={(event) => setSourceId(event.target.value)}
              >
                <option value="">{zh ? '不关联经历' : 'No linked entry'}</option>
                {sources.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {new Date(entry.createdAt).toLocaleString(language)} ·{' '}
                    {(splitEntryContent(entry.content).body || entry.title).slice(0, 32)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="principle-writing__visibility">
            <input
              type="checkbox"
              checked={visibility === 'allowed'}
              aria-describedby={showSourceAccess ? sourceAccessId : undefined}
              disabled={busy}
              onChange={(event) =>
                setVisibilityOverride(event.target.checked ? 'allowed' : 'private')
              }
            />
            {zh ? '允许 AI 可见' : 'Allow AI access'}
          </label>
        </div>
        {showSourceAccess && (
          <p className="principle-writing__context" id={sourceAccessId} role="status">
            {zh
              ? '关联来源未授权时，AI 也不能读取这条原则。'
              : 'AI access also requires permission for the linked sources.'}
          </p>
        )}
      </div>
    </div>
  );
}
