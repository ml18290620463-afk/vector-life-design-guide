import { SilkIllustration } from '../../components/silk/SilkIllustration';
import React from 'react';
import { createPortal } from 'react-dom';
import { Plus, X } from 'lucide-react';
import { currentPrinciples, revisionLineage } from '../../services/principleRevision';
import { PastActionDialog } from '../../components/PastActionDialog';

import type { useArchivePrinciples } from './useArchivePrinciples';
const UNCATEGORIZED_SECTION = '__uncategorized__';
const ALL_SECTION = '__all__';

export function PrincipleLibraryHeader({
  model,
  actionsHost,
}: {
  actionsHost?: HTMLElement | null;
  model: ReturnType<typeof useArchivePrinciples>;
}) {
  const {
    language,
    t,
    principles,
    onDeletePrinciple,
    displayFirst,
    onManagementChange,
    practiceReflectionContext,
    onPracticeReflectionContextDismiss,
    selectedSection,
    setSelectedSection,
    managementOpen,
    setManagementOpen,
    busy,
    saveError,
    setSaveError,
    deletingId,
    pendingDeletion,
    setPendingDeletion,
    changedElsewhere,
    confirmExit,
    setConfirmExit,
    managementButtonRef,
    pendingNavigation,
    allowNavigation,
    runMutation,
    closeManagement,
    allTags,
  } = model;
  const hasVersions = deletingId && revisionLineage(principles, deletingId).length > 1;
  const count = currentPrinciples(principles).length;
  const showInvitation = count === 0 && !practiceReflectionContext && !model.emptyReason;
  const writeButton = (
    <button
      type="button"
      ref={managementButtonRef}
      className="principle-write"
      aria-label={language === 'zh' ? '写原则' : 'Write a principle'}
      title={language === 'zh' ? '新建原则' : 'New principle'}
      aria-haspopup="dialog"
      disabled={busy}
      onClick={() => {
        setSaveError('');
        setManagementOpen(true);
        setSelectedSection(ALL_SECTION);
        onManagementChange?.(true);
      }}
    >
      <Plus size={21} strokeWidth={1.6} aria-hidden="true" />
      {showInvitation && (language === 'zh' ? '写原则' : 'Write a principle')}
    </button>
  );
  const cancelDelete = () => {
    setSaveError('');
    setPendingDeletion(undefined);
  };
  return (
    <>
      {!deletingId && saveError && !changedElsewhere && <p role="alert">{saveError}</p>}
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
          title={
            hasVersions
              ? language === 'zh'
                ? '删除这条原则及所有版本？'
                : 'Delete this principle and all versions?'
              : language === 'zh'
                ? '删除这条原则？'
                : 'Delete this principle?'
          }
          busy={busy}
          onCancel={cancelDelete}
        >
          <p>{pendingDeletion?.text}</p>
          {changedElsewhere && !busy && (
            <p role="alert">
              {language === 'zh'
                ? '这条原则已变更，请返回后重新选择。'
                : 'This principle changed. Go back and select it again.'}
            </p>
          )}
          <p>
            {language === 'zh'
              ? '保留原始经历。关联的定向和推进将仅自己可见，相关草稿会删除。'
              : 'Original entries will stay. Linked directions and progress will become private. Linked drafts will be deleted.'}
          </p>
          {saveError && <p role="alert">{saveError}</p>}
          <div className="past-action-dialog__actions">
            <button data-cancel disabled={busy} onClick={cancelDelete}>
              {language === 'zh' ? '取消' : 'Cancel'}
            </button>
            <button
              disabled={busy || changedElsewhere}
              onClick={() =>
                void runMutation(
                  () => onDeletePrinciple(deletingId),
                  () => setPendingDeletion(undefined),
                )
              }
            >
              {language === 'zh' ? '确认删除' : 'Delete'}
            </button>
          </div>
        </PastActionDialog>
      )}
      {!managementOpen && <h2 className="sr-only">{t.principlesLibrary}</h2>}

      {displayFirst &&
        !managementOpen &&
        (showInvitation ? (
          <div className="past-start">
            <SilkIllustration shape="insight" />
            <p>
              {language === 'zh'
                ? '经历之后，留下些什么？'
                : 'What stays with you after the experience?'}
            </p>
            {writeButton}
          </div>
        ) : actionsHost ? (
          createPortal(writeButton, actionsHost)
        ) : (
          <div className="principle-library-heading">{writeButton}</div>
        ))}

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
          <small>
            {practiceReflectionContext.nextStep === 'end'
              ? language === 'zh'
                ? '已结束的行动'
                : 'Completed action'
              : language === 'zh'
                ? '本次推进'
                : 'Latest progress'}
          </small>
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
    </>
  );
}
