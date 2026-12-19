import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronUp, Plus, X } from 'lucide-react';
import { PrincipleSourcePicker, PrincipleSourcePreview } from './PrincipleSourcePicker';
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
    onPracticeReflectionContextDismiss,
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
    changedElsewhere,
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
    ['trigger', zh ? '适用时刻' : 'When'],
    ['action', zh ? '具体做法' : 'Action'],
    ['exception', zh ? '例外情况' : 'Exceptions'],
  ] as const;
  const [selectedNote, setSelectedNote] = useState(() =>
    Math.max(
      0,
      fields.findIndex(([key]) => annotation[key]?.trim()),
    ),
  );
  const [noteKey, noteLabel] = fields[selectedNote];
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
    if (changedElsewhere || !editorText.trim() || editorOverLimit) return;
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
          !sourceId && practiceReflectionContext
            ? [practiceReflectionContext.practiceRecordId]
            : [],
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
          disabled={busy || changedElsewhere || !editorText.trim() || editorOverLimit}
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

      {changedElsewhere && !busy && (
        <p role="alert">
          {zh
            ? '这条原则已在其他页面变更。请先复制修改，再返回查看。'
            : 'This principle changed in another tab. Copy your edits before going back.'}
        </p>
      )}
      {!editingPrinciple && source && (
        <PrincipleSourcePreview key={source.id} entry={source} language={language} />
      )}
      {!editingPrinciple && !source && practiceReflectionContext && (
        <div className="principle-writing__context">
          <details className="principle-source-preview">
            <summary>
              <ChevronDown size={14} aria-hidden />
              <span>{zh ? '来自推进' : 'Progress'}</span>
              <span>{practiceReflectionContext.actionTitle}</span>
            </summary>
            <time dateTime={practiceReflectionContext.occurredOn}>
              {practiceReflectionContext.occurredOn} · {practiceReflectionContext.actionTitle}
            </time>
            <p>{practiceReflectionContext.result}</p>
          </details>
          {onPracticeReflectionContextDismiss && (
            <button
              type="button"
              disabled={busy}
              aria-label={zh ? '移除推进来源' : 'Remove progress source'}
              onClick={() => {
                onPracticeReflectionContextDismiss();
                editorTextareaRef.current?.focus();
              }}
            >
              <X size={16} aria-hidden />
            </button>
          )}
        </div>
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
            <PrincipleSourcePicker
              entries={sources}
              selected={source}
              choose={(id) => {
                if (practiceReflectionContext) onPracticeReflectionContextDismiss?.();
                setSourceId(id);
              }}
              language={language}
              busy={busy}
            />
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
          {showSourceAccess && (
            <span hidden id={sourceAccessId}>
              {zh ? '还需关联来源的授权。' : 'Linked sources must also allow AI access.'}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
