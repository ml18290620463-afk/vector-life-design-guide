import { PrivateVisibilityIcon } from '../../components/PrivateVisibilityIcon';
import React from 'react';
import { motion } from 'motion/react';
import { Pencil, Shield, Star, Trash2 } from 'lucide-react';

import type { useArchivePrinciples } from './useArchivePrinciples';
const PRINCIPLE_MAX_LENGTH = 120;
const UNCATEGORIZED_SECTION = '__uncategorized__';
const ALL_SECTION = '__all__';
type PrincipleSection = 'extract' | typeof ALL_SECTION | string;


export function PrincipleLibraryList({ model }: { model: ReturnType<typeof useArchivePrinciples> }) {
  const { onOpenFutureAction, theme, language, t, principles, onAddPrinciple, onDeletePrinciple, onUpdatePrinciple, onRevisePrinciple, displayFirst, onManagementChange, practiceReflectionContext, onPracticeReflectionContextDismiss, emptyReason, newPrincipleText, setNewPrincipleText, annotationOpen, setAnnotationOpen, annotation, setAnnotation, selectedSection, setSelectedSection, managementOpen, setManagementOpen, editingPrincipleId, setEditingPrincipleId, editingPrincipleText, setEditingPrincipleText, revisionKind, setRevisionKind, busy, setBusy, saveError, setSaveError, deletingId, setDeletingId, confirmExit, setConfirmExit, editorTextareaRef, managementButtonRef, wasManagementOpenRef, pendingNavigation, allowNavigation, dirty, runMutation, closeManagement, requestCloseManagement, visibilityChoice, editingPrinciple, editorText, editorOverLimit, allTags, visiblePrinciples, years } = model;
  return (<>
        {/* Each tag owns one focused display page. */}
        {(!displayFirst || !managementOpen) &&
          (displayFirst || selectedSection !== 'extract') &&
          (visiblePrinciples.length === 0 ? (
            <div
              className="principles-library__empty flex flex-col items-center justify-center py-12 rounded-xl bg-white/70"
            >
              <Shield
                className="principles-library__empty-icon w-12 h-12 mb-4 text-slate-300"
              />
              <p
                className="principles-library__empty-copy text-sm text-slate-500"
              >
                {emptyReason === 'source-deletion'
                  ? language === 'zh'
                    ? '关联经历已删除，原有原则已同步清理。新的理解会在回看中慢慢沉淀。'
                    : 'Related entries were deleted, so the related principles were also cleared. New understanding can be distilled through review.'
                  : t.noPrinciples}
              </p>
            </div>
          ) : (
            <div
              className={`mobile-principles-view__list space-y-6 ${displayFirst ? 'principles-library' : ''}`}
            >
              {years.map((year) => (
                <div key={year} className="mobile-principles-view__year space-y-4">
                  {!displayFirst && (
                    <div className="mobile-principles-view__year-label flex items-center gap-4">
                      <span className="ds-meta">
                        {t.formedThrough.replace('{year}', year.toString())}
                      </span>
                    </div>
                  )}
                  <div
                    className={`grid grid-cols-1 gap-4 ${displayFirst ? 'principles-library__grid' : ''}`}
                  >
                    {visiblePrinciples
                      .filter((p) => p.year === year)
                      .sort((a, b) => b.createdAt - a.createdAt)
                      .map((principle, idx) => {
                        return (
                          <motion.div
                            key={principle.id}
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: idx * 0.1 }}
                            className="mobile-principle-card principle-card group relative border p-5 transition-all overflow-hidden"
                          >
                            <div className="mobile-principle-card__layout flex justify-between items-start gap-4">
                              <div className="mobile-principle-card__content flex gap-4">
                                {!displayFirst && (
                                  <div
                                    className="mt-1 w-1.5 h-1.5 rounded-full bg-[var(--accent-link)]"
                                  />
                                )}
                                <div>
                                  <p
                                    className="text-sm leading-relaxed tracking-wide text-[var(--ink)]"
                                  >
                                    {principle.text}
                                  </p>
                                  <small>
                                    {principle.aiVisibility !== 'allowed' && (
                                      <PrivateVisibilityIcon />
                                    )}
                                    {principle.aiVisibility === 'allowed'
                                      ? '允许 AI 可见 · 仍受来源权限限制'
                                      : '仅自己可见'}
                                  </small>
                                  {!displayFirst && principle.application && (
                                    <dl className="principle-application">
                                      <div>
                                        <dt>{language === 'zh' ? '当' : 'When'}</dt>
                                        <dd>{principle.application.trigger}</dd>
                                      </div>
                                      <div>
                                        <dt>{language === 'zh' ? '就' : 'Do'}</dt>
                                        <dd>{principle.application.action}</dd>
                                      </div>
                                      <div>
                                        <dt>{language === 'zh' ? '例外' : 'Except'}</dt>
                                        <dd>
                                          {principle.application.exception ||
                                            (language === 'zh' ? '尚未补充' : 'Not specified')}
                                        </dd>
                                      </div>
                                    </dl>
                                  )}
                                </div>
                              </div>
                              {(!displayFirst || !managementOpen) && (
                                <div className="mobile-principle-card__actions flex items-center gap-2">
                                  {onOpenFutureAction && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onOpenFutureAction({
                                          principleId: principle.id,
                                          sourceEntryId: principle.derivedFromEntryIds?.[0],
                                          evidenceEntryIds: principle.derivedFromEntryIds,
                                          rationale: principle.text,
                                        })
                                      }
                                    >
                                      {language === 'zh'
                                        ? '实践这条原则'
                                        : 'Practice this principle'}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className="principle-card__icon-action"
                                    disabled={busy}
                                    onClick={() => {
                                      if (displayFirst) {
                                        setNewPrincipleText('');
                                        setAnnotation({ trigger: '', action: '' });
                                        setEditingPrincipleId(principle.id);
                                        setEditingPrincipleText(principle.text);
                                        setAnnotation(
                                          principle.application ?? { trigger: '', action: '' },
                                        );
                                        setRevisionKind('correction');
                                        setManagementOpen(true);
                                        onManagementChange?.(true);
                                        return;
                                      }
                                      setEditingPrincipleId(principle.id);
                                      setEditingPrincipleText(principle.text);
                                      setAnnotation(
                                        principle.application ?? { trigger: '', action: '' },
                                      );
                                      setRevisionKind('correction');
                                    }}
                                    aria-label={
                                      language === 'zh'
                                        ? `编辑原则：${principle.text}`
                                        : `Edit principle: ${principle.text}`
                                    }
                                    title={language === 'zh' ? '编辑原则' : 'Edit principle'}
                                  >
                                    <Pencil className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void runMutation(() =>
                                        onUpdatePrinciple({
                                          ...principle,
                                          showOnHome: !principle.showOnHome,
                                        }),
                                      )
                                    }
                                    disabled={busy}
                                    aria-label={t.showOnHome}
                                    aria-pressed={principle.showOnHome}
                                    className="principle-card__icon-action"
                                    title={t.showOnHome}
                                  >
                                    <Star
                                      className={`w-4 h-4 ${principle.showOnHome ? 'fill-[var(--accent-link)]/20' : ''}`}
                                    />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => {
                                      setSaveError('');
                                      setDeletingId(principle.id);
                                    }}
                                    aria-label={
                                      language === 'zh'
                                        ? `删除原则：${principle.text}`
                                        : `Delete principle: ${principle.text}`
                                    }
                                    title={language === 'zh' ? '删除原则' : 'Delete principle'}
                                    className="mobile-principle-card__delete-button"
                                  >
                                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                                  </button>
                                </div>
                              )}
                            </div>
                            {displayFirst && <div className="principle-card__meta-row">
                              <time className="principle-card__formed-year">{language === 'zh' ? `形成于 ${principle.year}` : `Formed in ${principle.year}`}</time>
                              <span className="principle-card__basis">{language === 'zh' ? '作为行动依据' : 'Use as an action basis'}</span>
                            </div>}
                          </motion.div>
                        );
                      })}
                  </div>
                </div>
              ))}
            </div>
          ))}
  </>);
}
