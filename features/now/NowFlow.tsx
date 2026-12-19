import { useAvatarLanguage } from '../../hooks/useSharedLanguage';
import React, { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { generateSecureId } from '../../services/idGenerator';
import type { DiaryEntry, Language } from '../../types';
import { useWorkspaceReady } from '../../hooks/useWorkspaceReady';
import { useNowDraft } from './hooks/useNowDraft';
import { useToast } from './hooks/useToast';
import { NowPage } from './components/NowPage';
import {
  buildRecordFromDraft,
  getDisabledSendReason,
  recordToDiaryEntry,
  validateMaterials,
  validateTags,
} from './state/nowRules';
import { readCustomAnchors } from './state/nowStorage';
import type { NowRoute } from './types/now';

const TagSelectPage = React.lazy(() =>
  import('./components/TagSelectPage').then((module) => ({ default: module.TagSelectPage })),
);

export interface NowFlowProps {
  route: NowRoute;
  language: Language;
  mobileShell?: boolean;
  onRouteChange: (route: NowRoute) => void;
  onExit: () => void;
  onPersistRecord: (
    payload: Omit<DiaryEntry, 'id' | 'createdAt' | 'isLocked'> & { id?: string },
  ) => Promise<DiaryEntry>;
  onRecordComplete?: () => void;
  /** Open the saved record in Past after persistence succeeds. */
  onReviewSavedRecord?: (entry: DiaryEntry) => void;
  pastEntries?: DiaryEntry[];
}

export const NowFlow: React.FC<NowFlowProps> = ({
  route,
  language: _language,
  mobileShell = false,
  onRouteChange,
  onExit,
  onPersistRecord,
  onRecordComplete,
  onReviewSavedRecord,
  pastEntries = [],
}) => {
  const { t } = useAvatarLanguage();
  const {
    draft,
    setDraft,
    saveDraft,
    discardDraft,
    resetAfterSend,
    ready,
    error: draftError,
    retryLoad,
  } = useNowDraft();
  const { toastMessage, showToast } = useToast();
  const [sending, setSending] = useState(false);
  const editorContainer = useRef<HTMLDivElement>(null);
  const resumeWriting = useRef<{ start: number; end: number } | null>(null);
  const scrollPositions = useRef<{ element: HTMLElement; top: number }[]>([]);
  const changeRecordingRoute = (next: NowRoute) => {
    if (next === 'tags') {
      const input = editorContainer.current?.querySelector('textarea');
      if (input) resumeWriting.current = { start: input.selectionStart, end: input.selectionEnd };
      const positions: { element: HTMLElement; top: number }[] = [];
      // Restore both the long text and the card's own scroll after closing tags.
      let element: HTMLElement | null = input ?? editorContainer.current;
      while (element) {
        positions.push({ element, top: element.scrollTop });
        element = element.parentElement as HTMLDivElement | null;
      }
      if (document.scrollingElement instanceof HTMLElement)
        positions.push({
          element: document.scrollingElement,
          top: document.scrollingElement.scrollTop,
        });
      scrollPositions.current = positions;
    }
    onRouteChange(next);
  };
  useLayoutEffect(() => {
    if (route !== 'now') return;
    const input = editorContainer.current?.querySelector('textarea');
    if (resumeWriting.current && input) {
      input.focus({ preventScroll: true });
      input.setSelectionRange(resumeWriting.current.start, resumeWriting.current.end);
      resumeWriting.current = null;
    }
    scrollPositions.current.forEach(({ element, top }) => {
      element.scrollTop = top;
    });
  }, [route]);
  const inFlight = useRef(false);
  const savedSubmission = pastEntries.some((entry) => entry.id === draft.submission_id);
  useWorkspaceReady(!!draftError || (ready && !savedSubmission));
  const cleanupStarted = useRef(false);
  useEffect(() => {
    if (!ready || !savedSubmission || inFlight.current || cleanupStarted.current) return;
    cleanupStarted.current = true;
    void resetAfterSend()
      .catch(() => false)
      .finally(() => {
        cleanupStarted.current = false;
      });
  }, [ready, savedSubmission, resetAfterSend]);
  const retry = useRef<{
    key: string;
    id: string;
    updatedAt: number;
  } | null>(null);

  const submitRecord = async () => {
    if (inFlight.current || savedSubmission) return false;
    const tagValidation = validateTags(draft.mood_tags, draft.event_tags, readCustomAnchors());
    const materialValidation = validateMaterials(draft.materials);
    if (tagValidation.ok === false) {
      showToast(tagValidation.message);
      return false;
    }
    if (materialValidation.ok === false) {
      showToast(materialValidation.message);
      return false;
    }
    const reason = getDisabledSendReason(draft);
    if (reason) {
      showToast(t(reason));
      return false;
    }
    setSending(true);
    inFlight.current = true;
    const record = buildRecordFromDraft(draft);
    const key = JSON.stringify(record);
    if (retry.current?.key !== key)
      retry.current = {
        key,
        id: draft.submission_id ?? generateSecureId('now'),
        updatedAt: Date.now(),
      };
    const attempt = retry.current;
    try {
      if (!(await saveDraft({ ...draft, submission_id: attempt.id })))
        throw new Error('草稿尚未安全保存，请重试');
      const resumedEntry = pastEntries.find((entry) => entry.id === attempt.id);
      const entryPayload = recordToDiaryEntry(record);
      entryPayload.updatedAt = attempt.updatedAt;
      const persistedEntry =
        resumedEntry ??
        (await onPersistRecord({
          ...entryPayload,
          id: attempt.id,
          aiVisibility: draft.aiVisibility === 'allowed' ? 'allowed' : 'private',
          aiConsentAt: Date.now(),
        }));
      // Start cleanup before navigation so unmount cannot flush the submitted draft again.
      const cleanup = resetAfterSend().catch(() => false);
      retry.current = null;
      try {
        if (onReviewSavedRecord) await onReviewSavedRecord(persistedEntry);
        else if (onRecordComplete) await onRecordComplete();
        else onExit();
        if (!onReviewSavedRecord) showToast(t('已保存', 'Saved'));
      } catch {
        showToast(
          t(
            '已保存到本机。回看暂时打不开，稍后可在过去查看。',
            'Saved on this device. Open Past later to review.',
          ),
        );
      }
      await cleanup;
      return true;
    } catch (error) {
      console.error('NowFlow: failed to persist local record', error);
      showToast(
        _language === 'zh'
          ? error instanceof Error
            ? error.message
            : '保存失败，请重试'
          : 'Could not save. Your draft is retained; please retry.',
      );
      return false;
    } finally {
      setSending(false);
      inFlight.current = false;
    }
  };

  if (!ready)
    return (
      <div className="now-shell" role="status">
        {draftError}
        {draftError && (
          <button type="button" onClick={retryLoad}>
            {t('重新读取草稿', 'Reload draft')}
          </button>
        )}
      </div>
    );

  if (savedSubmission)
    return draftError ? (
      <div className="now-shell" role="alert">
        {draftError}
        <button type="button" onClick={() => void resetAfterSend()}>
          {t('重试', 'Retry')}
        </button>
      </div>
    ) : null;

  return (
    <div className={`now-shell now-shell--light ${mobileShell ? 'now-flow--mobile-shell' : ''}`}>
      {draftError && (
        <div role="alert" className="now-draft-status">
          {draftError}
          {draftError && (
            <button type="button" onClick={() => void saveDraft()}>
              {t('重试保存', 'Retry saving')}
            </button>
          )}
        </div>
      )}
      {(route === 'now' || route === 'tags') && (
        <div className="now-editor-container" ref={editorContainer} hidden={route === 'tags'}>
          <NowPage
            draft={draft}
            setDraft={setDraft}
            sending={sending}
            onSend={() => void submitRecord()}
            onSaveDraft={saveDraft}
            onDiscardDraft={discardDraft}
            onExit={onExit}
            onRouteChange={changeRecordingRoute}
            showToast={showToast}
            mobileShell={mobileShell}
          />
        </div>
      )}
      {route === 'tags' && (
        <Suspense fallback={<div className="now-shell" aria-busy="true" />}>
          <TagSelectPage
            draft={draft}
            setDraft={setDraft}
            onBack={() => onRouteChange('now')}
            showToast={showToast}
          />
        </Suspense>
      )}
      {toastMessage && <div className="now-toast">{toastMessage}</div>}
    </div>
  );
};
