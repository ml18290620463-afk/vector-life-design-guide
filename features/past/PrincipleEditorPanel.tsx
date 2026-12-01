import React from 'react';
import { ArrowLeft, Check, Plus, Trash2 } from 'lucide-react';
import { PastActionDialog } from '../../components/PastActionDialog';
import { CyberButton } from '../../components/CyberButton';

import type { useArchivePrinciples } from './useArchivePrinciples';
const PRINCIPLE_MAX_LENGTH = 120;
const UNCATEGORIZED_SECTION = '__uncategorized__';
const ALL_SECTION = '__all__';
type PrincipleSection = 'extract' | typeof ALL_SECTION | string;


export function PrincipleEditorPanel({ model }: { model: ReturnType<typeof useArchivePrinciples> }) {
  const { onOpenFutureAction, theme, language, t, principles, onAddPrinciple, onDeletePrinciple, onUpdatePrinciple, onRevisePrinciple, displayFirst, onManagementChange, practiceReflectionContext, onPracticeReflectionContextDismiss, emptyReason, newPrincipleText, setNewPrincipleText, annotationOpen, setAnnotationOpen, annotation, setAnnotation, selectedSection, setSelectedSection, managementOpen, setManagementOpen, editingPrincipleId, setEditingPrincipleId, editingPrincipleText, setEditingPrincipleText, revisionKind, setRevisionKind, busy, setBusy, saveError, setSaveError, deletingId, setDeletingId, confirmExit, setConfirmExit, editorTextareaRef, managementButtonRef, wasManagementOpenRef, pendingNavigation, allowNavigation, dirty, runMutation, closeManagement, requestCloseManagement, visibilityChoice, editingPrinciple, editorText, editorOverLimit, allTags, visiblePrinciples, years } = model;
  return (<>
        {/* Extraction is deliberately isolated from the principle library. */}
        {managementOpen && (displayFirst || selectedSection === 'extract') && (
          <div
            className={
              displayFirst
                ? 'principle-editor-composer'
                : 'mobile-principles-view__composer border p-6 rounded-sm mb-12 relative overflow-hidden group bg-white/80 border-slate-200 shadow-sm'
            }
          >
            <div className="principle-editor-layout">
              {
                <header className="principle-editor__header">
                  <button
                    type="button"
                    className="principle-editor-screen__back"
                    aria-label={language === 'zh' ? '返回' : 'Back'}
                    disabled={busy}
                    onClick={requestCloseManagement}
                  >
                    <ArrowLeft aria-hidden="true" />
                  </button>
                  <div className="principle-editor__heading">
                    <h2>
                      {editingPrinciple
                        ? language === 'zh'
                          ? '编辑原则'
                          : 'Edit principle'
                        : language === 'zh'
                          ? '写下原则'
                          : 'Write a principle'}
                    </h2>
                  </div>
                  <CyberButton
                    onClick={() => {
                      if (!editorText.trim() || editorOverLimit) return;
                      void runMutation(
                        async () => {
                          const aiVisibility = await visibilityChoice.request();
                          if (!aiVisibility) return;
                          const consent = {
                            aiVisibility,
                            aiConsentAt: Math.max(
                              Date.now(),
                              (editingPrinciple?.aiConsentAt ?? 0) + 1,
                            ),
                          };
                          const application =
                            annotation.trigger ||
                            annotation.action ||
                            annotation.exception ||
                            editingPrinciple?.application
                              ? annotation
                              : undefined;
                          if (editingPrinciple) {
                            if (
                              editorText.trim() !== editingPrinciple.text.trim() &&
                              onRevisePrinciple
                            ) {
                              await onRevisePrinciple(
                                editingPrinciple,
                                editorText.trim(),
                                revisionKind,
                                { ...consent, application },
                              );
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
                              true,
                              undefined,
                              application,
                              undefined,
                              [],
                              practiceReflectionContext
                                ? [practiceReflectionContext.practiceRecordId]
                                : [],
                              aiVisibility,
                            );
                          }
                        },
                        () => {
                          setNewPrincipleText('');
                          setAnnotation({ trigger: '', action: '' });
                          setEditingPrincipleId(null);
                          setEditingPrincipleText('');
                          setRevisionKind('correction');
                          if (displayFirst) {
                            setManagementOpen(false);
                            onManagementChange?.(false);
                          }
                        },
                      );
                    }}
                    disabled={busy || !editorText.trim() || editorOverLimit}
                    className="principle-editor__save-button w-full"
                    theme={theme}
                  >
                    {displayFirst ? (
                      <Check className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Plus className="w-4 h-4" aria-hidden="true" />
                    )}
                    {displayFirst
                      ? editingPrinciple
                        ? language === 'zh'
                          ? '保存修改'
                          : 'Save changes'
                        : language === 'zh'
                          ? '保存'
                          : 'Keep this sentence'
                      : t.addPrinciple}
                  </CyberButton>{' '}
                </header>
              }

              <main className="principle-editor__writing">
                <label
                  htmlFor="archive-principle-text"
                  className={
                    displayFirst
                      ? 'principle-editor__field-label'
                      : 'mobile-principles-view__reflection-hint'
                  }
                >
                  {displayFirst
                    ? language === 'zh'
                      ? '这一条'
                      : 'Principle'
                    : language === 'zh'
                      ? '让经历成为理解，让理解照亮下一次选择。'
                      : 'Let experience become understanding, and understanding illuminate your next choice.'}
                </label>
                <textarea
                  disabled={busy}
                  id="archive-principle-text"
                  ref={editorTextareaRef}
                  autoFocus
                  value={editorText}
                  onChange={(e) => {
                    const nextText = e.target.value;
                    if (editingPrinciple) setEditingPrincipleText(nextText);
                    else setNewPrincipleText(nextText);
                  }}
                  aria-label={
                    editingPrinciple
                      ? language === 'zh'
                        ? `编辑原则：${editingPrinciple.text}`
                        : `Edit principle: ${editingPrinciple.text}`
                      : t.addPrinciple
                  }
                  placeholder={
                    language === 'zh'
                      ? '例如：在重要的决定之前，先回到事实。'
                      : 'For example: Verify the facts before making a judgment.'
                  }
                  className={`mobile-principles-view__textarea w-full border p-3 text-sm focus:border-vector-cyan-brand outline-none min-h-[80px] resize-none font-mono ${theme === 'light' ? 'bg-vector-cyan-brand/2 border-vector-cyan-brand/5 text-vector-ink-strong placeholder:text-vector-slate-soft/30' : 'bg-black border-white/5 text-cyan-400 placeholder:text-cyan-900'} ${editorOverLimit ? 'border-vector-magenta/50' : ''}`}
                />
                {(editorOverLimit || editorText.length >= 100) && (
                  <div className="principle-editor__counter">
                    <span className={editorOverLimit ? 'is-warning' : ''}>
                      {t.charLimit.replace('{count}', editorText.length.toString())}
                    </span>
                    {editorOverLimit && <span role="alert">{t.charLimitWarning}</span>}
                  </div>
                )}
                {editingPrinciple && editorText.trim() !== editingPrinciple.text.trim() && (
                  <fieldset className="principle-editor__revision-choice">
                    <legend className="sr-only">
                      {language === 'zh' ? '修改类型' : 'Revision type'}
                    </legend>
                    <label>
                      <input
                        type="radio"
                        name="principle-revision-kind"
                        checked={revisionKind === 'correction'}
                        onChange={() => setRevisionKind('correction')}
                      />{' '}
                      <span>{language === 'zh' ? '修正原话' : 'Correct the original'}</span>
                    </label>
                    <label>
                      <input
                        type="radio"
                        name="principle-revision-kind"
                        checked={revisionKind === 'evolution'}
                        onChange={() => setRevisionKind('evolution')}
                      />{' '}
                      <span>{language === 'zh' ? '记录新的变化' : 'Record a change'}</span>
                    </label>
                  </fieldset>
                )}
                <button
                  type="button"
                  className="principle-editor__optional"
                  aria-haspopup="dialog"
                  disabled={busy}
                  onClick={() => setAnnotationOpen(true)}
                >
                  <Plus size={16} aria-hidden="true" />
                  {language === 'zh' ? '补充说明' : 'Add details'}
                  <span>
                    {annotation.trigger.trim() ||
                    annotation.action.trim() ||
                    annotation.exception?.trim()
                      ? language === 'zh'
                        ? '已补充'
                        : 'Added'
                      : language === 'zh'
                        ? '选填'
                        : 'Optional'}
                  </span>
                </button>
                {annotationOpen && (
                  <PastActionDialog
                    title={language === 'zh' ? '补充说明' : 'Additional details'}
                    className="principle-details-dialog"
                    onCancel={() => setAnnotationOpen(false)}
                  >
                    <p className="principle-details-dialog__hint">
                      {language === 'zh'
                        ? '为下一次用到这条原则，留一点提示。'
                        : 'Leave a cue for the next time you use this principle.'}
                    </p>
                    <div className="principle-editor__annotations">
                      <label>
                        {' '}
                        {language === 'zh' ? '适用时刻 · 可选' : 'When · optional'}
                        <textarea
                          aria-label={language === 'zh' ? '适用时刻' : 'When'}
                          rows={2}
                          disabled={busy}
                          value={annotation.trigger}
                          onChange={(event) =>
                            setAnnotation((value) => ({ ...value, trigger: event.target.value }))
                          }
                        />
                      </label>
                      <label>
                        {' '}
                        {language === 'zh' ? '具体做法 · 可选' : 'Action · optional'}
                        <textarea
                          aria-label={language === 'zh' ? '具体做法' : 'Action'}
                          rows={2}
                          disabled={busy}
                          value={annotation.action}
                          onChange={(event) =>
                            setAnnotation((value) => ({ ...value, action: event.target.value }))
                          }
                        />
                      </label>
                      <label>
                        {language === 'zh' ? '不适用的情况 · 可选' : 'Exceptions · optional'}
                        <textarea
                          aria-label={language === 'zh' ? '不适用的情况' : 'Exceptions'}
                          rows={2}
                          maxLength={240}
                          disabled={busy}
                          value={annotation.exception ?? ''}
                          onChange={(event) =>
                            setAnnotation((value) => ({ ...value, exception: event.target.value }))
                          }
                        />
                      </label>
                    </div>
                    <button
                      type="button"
                      data-cancel
                      className="principle-details-dialog__done"
                      onClick={() => setAnnotationOpen(false)}
                    >
                      {language === 'zh' ? '完成' : 'Done'}
                    </button>
                  </PastActionDialog>
                )}
              </main>

              <footer className="principle-editor__footer">
                {displayFirst && editingPrinciple && (
                  <button
                    type="button"
                    disabled={busy}
                    className="mobile-principles-view__delete-button"
                    onClick={() => {
                      setSaveError('');
                      setDeletingId(editingPrinciple.id);
                      closeManagement();
                    }}
                  >
                    <Trash2 aria-hidden="true" /> {t.deletePrinciple}
                  </button>
                )}
              </footer>
            </div>
          </div>
        )}

  </>);
}
