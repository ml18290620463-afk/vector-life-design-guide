import React from 'react';
import { createPortal } from 'react-dom';
import { Pencil, X } from 'lucide-react';
import { currentPrinciples } from '../../services/principleRevision';
import { PastActionDialog } from '../../components/PastActionDialog';

import type { useArchivePrinciples } from './useArchivePrinciples';
const UNCATEGORIZED_SECTION = '__uncategorized__';
const ALL_SECTION = '__all__';

/** A folded ribbon coming to rest in a pen stroke. */
function PrincipleMark() {
  return (
    <svg viewBox="0 0 184 104" fill="none" aria-hidden="true">
      <defs>
        <linearGradient
          id="principle-fold"
          x1="57"
          y1="83"
          x2="142"
          y2="12"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#679aca" />
          <stop offset=".45" stopColor="#b6d7f5" />
          <stop offset="1" stopColor="#e1edfc" />
        </linearGradient>
      </defs>
      <path
        d="M8 95C23 90 54 86 69 88C85 90 47 98 57 99C68 100 108 84 167 89"
        stroke="#b1cbe5"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M51 90C68 75 56 47 100 30C118 23 144 21 161 6C142 42 122 61 100 67C78 73 63 73 51 90Z"
        fill="url(#principle-fold)"
      />
      <path d="M51 90C91 48 131 56 161 6C133 67 87 63 51 90Z" fill="#7ba8d4" />
      <path d="M51 90C89 46 132 53 161 6" stroke="#f8fcff" strokeWidth="2" />
      <path d="M44 95C65 75 78 65 101 55" stroke="#416e9c" strokeWidth="2" strokeLinecap="round" />
      <path
        d="M66 63C79 32 120 26 141 21"
        stroke="#fff"
        strokeOpacity=".75"
        strokeLinecap="round"
      />
    </svg>
  );
}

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
    setDeletingId,
    confirmExit,
    setConfirmExit,
    managementButtonRef,
    pendingNavigation,
    allowNavigation,
    runMutation,
    closeManagement,
    allTags,
  } = model;
  const count = currentPrinciples(principles).length;
  const showInvitation = count === 0 && !practiceReflectionContext && !model.emptyReason;
  const writeButton = (
    <button
      type="button"
      ref={managementButtonRef}
      className="principle-write"
      aria-haspopup="dialog"
      disabled={busy}
      onClick={() => {
        setSaveError('');
        setManagementOpen(true);
        setSelectedSection(ALL_SECTION);
        onManagementChange?.(true);
      }}
    >
      <Pencil size={16} strokeWidth={1.6} aria-hidden="true" />
      {language === 'zh' ? '写原则' : 'Write a principle'}
    </button>
  );
  const cancelDelete = () => {
    setSaveError('');
    setDeletingId(null);
  };
  return (
    <>
      {!deletingId && saveError && <p role="alert">{saveError}</p>}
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
          title={language === 'zh' ? '删除这条原则？' : 'Delete this principle?'}
          busy={busy}
          onCancel={cancelDelete}
        >
          <p>{principles.find((p) => p.id === deletingId)?.text}</p>
          {saveError && <p role="alert">{saveError}</p>}
          <div className="past-action-dialog__actions">
            <button data-cancel disabled={busy} onClick={cancelDelete}>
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

      {displayFirst &&
        !managementOpen &&
        (showInvitation ? (
          <div className="past-start">
            <PrincipleMark />
            <p>
              {language === 'zh'
                ? '下一次，你想提醒自己什么？'
                : 'What would you like to remember next time?'}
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
