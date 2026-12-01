import React from 'react';
import { Pencil, X } from 'lucide-react';
import { currentPrinciples } from '../../services/principleRevision';
import { PastActionDialog } from '../../components/PastActionDialog';

import type { useArchivePrinciples } from './useArchivePrinciples';
const PRINCIPLE_MAX_LENGTH = 120;
const UNCATEGORIZED_SECTION = '__uncategorized__';
const ALL_SECTION = '__all__';
type PrincipleSection = 'extract' | typeof ALL_SECTION | string;


export function PrincipleLibraryHeader({ model }: { model: ReturnType<typeof useArchivePrinciples> }) {
  const { onOpenFutureAction, theme, language, t, principles, onAddPrinciple, onDeletePrinciple, onUpdatePrinciple, onRevisePrinciple, displayFirst, onManagementChange, practiceReflectionContext, onPracticeReflectionContextDismiss, emptyReason, newPrincipleText, setNewPrincipleText, annotationOpen, setAnnotationOpen, annotation, setAnnotation, selectedSection, setSelectedSection, managementOpen, setManagementOpen, editingPrincipleId, setEditingPrincipleId, editingPrincipleText, setEditingPrincipleText, revisionKind, setRevisionKind, busy, setBusy, saveError, setSaveError, deletingId, setDeletingId, confirmExit, setConfirmExit, editorTextareaRef, managementButtonRef, wasManagementOpenRef, pendingNavigation, allowNavigation, dirty, runMutation, closeManagement, requestCloseManagement, visibilityChoice, editingPrinciple, editorText, editorOverLimit, allTags, visiblePrinciples, years } = model;
  return (<>
        {saveError && <p role="alert">{saveError}</p>}
        {confirmExit && (
          <PastActionDialog
            title={language === 'zh' ? '放弃未保存的修改？' : 'Discard unsaved changes?'}
            onCancel={() => {
              pendingNavigation.current = null;
              setConfirmExit(false);
            }}
          >
            <div className="past-action-dialog__actions">
              <button
                data-cancel
                onClick={() => {
                  pendingNavigation.current = null;
                  setConfirmExit(false);
                }}
              >
                {language === 'zh' ? '继续编辑' : 'Keep editing'}
              </button>
              <button
                onClick={() => {
                  setNewPrincipleText('');
                  setAnnotation({ trigger: '', action: '' });
                  setConfirmExit(false);
                  closeManagement();
                  const target = pendingNavigation.current;
                  pendingNavigation.current = null;
                  if (target) {
                    allowNavigation.current = true;
                    target.click();
                    allowNavigation.current = false;
                  }
                }}
              >
                {language === 'zh' ? '放弃修改' : 'Discard'}
              </button>
            </div>
          </PastActionDialog>
        )}
        {deletingId && (
          <PastActionDialog
            title={language === 'zh' ? '删除这条原则？' : 'Delete this principle?'}
            busy={busy}
            onCancel={() => setDeletingId(null)}
          >
            <p>{principles.find((p) => p.id === deletingId)?.text}</p>
            {saveError && <p role="alert">{saveError}</p>}
            <div className="past-action-dialog__actions">
              <button data-cancel disabled={busy} onClick={() => setDeletingId(null)}>
                {language === 'zh' ? '取消' : 'Cancel'}
              </button>
              <button
                disabled={busy}
                onClick={() =>
                  void runMutation(
                    () => onDeletePrinciple(deletingId),
                    () => setDeletingId(null),
                  )
                }
              >
                {language === 'zh' ? '确认删除' : 'Delete'}
              </button>
            </div>
          </PastActionDialog>
        )}
        {!managementOpen && <h2 className="sr-only">{t.principlesLibrary}</h2>}

        {displayFirst && !managementOpen && (
          <div className="mobile-principles-view__result-header">
            <div>
              <strong>{language === 'zh' ? '我的沉淀' : 'My insights'}</strong>
              <small>
                {language === 'zh'
                  ? `${currentPrinciples(principles).length} 条原则`
                  : `${currentPrinciples(principles).length} principle${currentPrinciples(principles).length === 1 ? '' : 's'}`}
              </small>
            </div>
            <button
              type="button"
              ref={managementButtonRef}
              className="mobile-principles-view__manage-button"
              aria-expanded={managementOpen}
              onClick={() => {
                if (busy) return;
                if (
                  managementOpen &&
                  (newPrincipleText.trim() ||
                    (editingPrincipleId &&
                      editingPrincipleText !==
                        principles.find((p) => p.id === editingPrincipleId)?.text))
                ) {
                  pendingNavigation.current = null;
                  setConfirmExit(true);
                  return;
                }
                const next = !managementOpen;
                setManagementOpen(next);
                setSelectedSection(displayFirst ? ALL_SECTION : next ? 'extract' : ALL_SECTION);
                setEditingPrincipleId(null);
                onManagementChange?.(next);
              }}
            >
              {managementOpen ? <X aria-hidden="true" /> : <Pencil aria-hidden="true" />}
              {language === 'zh'
                ? managementOpen
                  ? '完成'
                  : '写原则'
                : managementOpen
                  ? 'Done'
                  : 'Write principles'}
            </button>
          </div>
        )}

        {displayFirst && practiceReflectionContext && !managementOpen && (
          <aside
            className="practice-reflection-context"
            aria-label={language === 'zh' ? '行动沉淀提示' : 'Action reflection prompt'}
          >
            <button
              type="button"
              className="practice-reflection-context__dismiss"
              aria-label={language === 'zh' ? '关闭行动提示' : 'Dismiss action prompt'}
              onClick={onPracticeReflectionContextDismiss}
            >
              <X aria-hidden="true" />
            </button>
            <small>{language === 'zh' ? '刚刚完成的行动' : 'Action just completed'}</small>
            <strong>{practiceReflectionContext.actionTitle}</strong>
            {practiceReflectionContext.result && <p>{practiceReflectionContext.result}</p>}
            <span>
              {language === 'zh'
                ? '什么值得留给下一次选择？'
                : 'What is worth carrying into your next choice?'}
            </span>
          </aside>
        )}

        {!displayFirst && (
          <nav
            className="principle-section-nav"
            aria-label={language === 'zh' ? '原则分区' : 'Principle sections'}
          >
            <button
              type="button"
              aria-current={selectedSection === 'extract' ? 'page' : undefined}
              onClick={() => setSelectedSection('extract')}
            >
              {language === 'zh' ? '萃取' : 'Extract'}
            </button>
            {!displayFirst &&
              allTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  aria-current={selectedSection === tag ? 'page' : undefined}
                  onClick={() => setSelectedSection(tag)}
                >
                  {tag}
                </button>
              ))}
            {!displayFirst && (
              <button
                type="button"
                aria-current={selectedSection === UNCATEGORIZED_SECTION ? 'page' : undefined}
                onClick={() => setSelectedSection(UNCATEGORIZED_SECTION)}
              >
                {language === 'zh' ? '未分类' : 'Uncategorized'}
              </button>
            )}
          </nav>
        )}

  </>);
}
