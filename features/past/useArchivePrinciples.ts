import { usePrincipleDraft } from './usePrincipleDraft';
import type { ActionDraftContext } from '../../types/future';
import { useEffect, useMemo, useState, useRef } from 'react';
import type { DiaryEntry, Language, Principle, PrincipleApplication } from '../../types';
import type { PrincipleRevisionKind } from '../../services/principleRevision';
import { currentPrinciples } from '../../services/principleRevision';
import type { TranslationDictionary } from '../../i18n/translations';
import { EVENT_TAGS } from '../now/constants/tags';
import type { PracticeReflectionContext } from '../../types/future';

export interface ArchivePrinciplesViewProps {
  entries?: DiaryEntry[];
  startWriting?: boolean;
  onPrincipleRestored?: () => void;
  onPrincipleSaved?: (saved: { id?: string; text: string; sourceId?: string }) => void;
  initialPrincipleId?: string;
  initialSourceId?: string;
  onOpenFutureAction?: (context: ActionDraftContext) => void;
  language?: Language;
  t: TranslationDictionary;
  principles: Principle[];
  onAddPrinciple: (
    text: string,
    year: number,
    showOnHome: boolean,
    derivedFromEntryIds?: string[],
    application?: PrincipleApplication,
    sourcePatternIds?: string[],
    tags?: string[],
    derivedFromPracticeIds?: string[],
    aiVisibility?: 'private' | 'allowed',
  ) => void | Promise<void | string>;
  onDeletePrinciple: (id: string) => void | Promise<void>;
  onUpdatePrinciple: (principle: Principle) => void | Promise<void>;
  onRevisePrinciple?: (
    original: Principle,
    text: string,
    revisionKind: PrincipleRevisionKind,
    consent?: Pick<Principle, 'aiVisibility' | 'aiConsentAt' | 'application'>,
  ) => void | Promise<void>;
  /** @deprecated Legacy data is accepted for migration compatibility and is never rendered here. */
  patterns?: Array<{ id: string; statement: string; status?: string }>;
  displayFirst?: boolean;
  onManagementChange?: (open: boolean) => void;
  practiceReflectionContext?: PracticeReflectionContext | null;
  onPracticeReflectionContextDismiss?: () => void;
  /** A short, session-only explanation after the user removes source entries. */
  emptyReason?: 'source-deletion';
}

const managementSources = (entries: DiaryEntry[]) =>
  entries
    .filter((e) => !e.isLocked && !e.isEncrypted && !(e.unlockAt && e.unlockAt > Date.now()))
    .sort((a, b) => b.createdAt - a.createdAt);

const PRINCIPLE_MAX_LENGTH = 120;
const UNCATEGORIZED_SECTION = '__uncategorized__';
const ALL_SECTION = '__all__';
type PrincipleSection = 'extract' | typeof ALL_SECTION | string;

export const useArchivePrinciples = ({
  entries = [],
  startWriting = false,
  onPrincipleRestored,
  onPrincipleSaved,
  initialPrincipleId,
  initialSourceId,
  onOpenFutureAction,
  language = 'zh',
  t,
  principles,
  onAddPrinciple,
  onDeletePrinciple,
  onUpdatePrinciple,
  onRevisePrinciple,
  displayFirst = false,
  onManagementChange,
  practiceReflectionContext,
  onPracticeReflectionContextDismiss,
  emptyReason,
}: ArchivePrinciplesViewProps) => {
  const sources = useMemo(() => managementSources(entries), [entries]);
  const [sourceId, setSourceId] = useState(
    () => sources.find((e) => e.id === initialSourceId)?.id ?? '',
  );
  const [newPrincipleText, setNewPrincipleText] = useState('');
  const [annotationOpen, setAnnotationOpen] = useState(false);
  const [annotation, setAnnotation] = useState<PrincipleApplication>({ trigger: '', action: '' });
  const [selectedSection, setSelectedSection] = useState<PrincipleSection>(
    displayFirst ? ALL_SECTION : 'extract',
  );
  const [activeId, setActiveId] = useState<string | null>(initialPrincipleId ?? null);
  const [lastSavedId, setLastSavedId] = useState<string | null>(null);
  useEffect(() => {
    if (initialPrincipleId) {
      setActiveId(initialPrincipleId);
      onPrincipleRestored?.();
    }
  }, [initialPrincipleId, onPrincipleRestored]);
  const [managementOpen, setManagementOpen] = useState(!displayFirst || !!sourceId || startWriting);
  // Keep the exact version the user started editing. Live vault refreshes must
  // never replace their text or silently switch the editor to a new principle.
  const [editingPrinciple, setEditingPrinciple] = useState<Principle>();
  const editingPrincipleId = editingPrinciple?.id;
  const [editingPrincipleText, setEditingPrincipleText] = useState('');
  const [revisionKind, setRevisionKind] = useState<PrincipleRevisionKind>('correction');

  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [pendingDeletion, setPendingDeletion] = useState<Principle>();
  const deletingId = pendingDeletion?.id;
  const selected = editingPrinciple ?? pendingDeletion;
  const current = currentPrinciples(principles);
  const changedElsewhere =
    !!selected &&
    JSON.stringify(current.find((p) => p.id === selected.id)) !== JSON.stringify(selected);
  const [confirmExit, setConfirmExit] = useState(false);
  const editorTextareaRef = useRef<HTMLTextAreaElement>(null);
  const managementButtonRef = useRef<HTMLButtonElement>(null);
  const wasManagementOpenRef = useRef(managementOpen);
  const pendingNavigation = useRef<HTMLElement | null>(null);
  const allowNavigation = useRef(false);
  const [visibilityOverride, setVisibilityOverride] = useState<'allowed' | 'private' | null>(null);
  const existingVisibility = editingPrinciple?.aiVisibility === 'allowed' ? 'allowed' : 'private';
  const visibility = visibilityOverride ?? existingVisibility;
  const dirty = Boolean(
    (sourceId && sourceId !== initialSourceId) ||
    newPrincipleText.trim() ||
    visibility !== existingVisibility ||
    annotation.trigger !== (editingPrinciple?.application?.trigger ?? '') ||
    (annotation.exception ?? '') !== (editingPrinciple?.application?.exception ?? '') ||
    annotation.action !== (editingPrinciple?.application?.action ?? '') ||
    (editingPrincipleId && editingPrincipleText !== editingPrinciple?.text),
  );
  const draftKey = editingPrincipleId
    ? 'edit:' + editingPrincipleId
    : initialSourceId
      ? 'entry:' + initialSourceId
      : practiceReflectionContext
        ? 'note:' + practiceReflectionContext.practiceRecordId
        : 'new';
  const draft = usePrincipleDraft(
    managementOpen && displayFirst ? 'v2:reflection:' + draftKey : undefined,
    {
      text: editingPrinciple ? editingPrincipleText : newPrincipleText,
      sourceId,
      trigger: annotation.trigger,
      action: annotation.action,
      exception: annotation.exception ?? '',
      revisionKind,
    },
    dirty,
    busy,
    (fields) => {
      if (editingPrinciple) setEditingPrincipleText(fields.text ?? editingPrinciple.text);
      else setNewPrincipleText(fields.text ?? '');
      if (!practiceReflectionContext && sources.some((e) => e.id === fields.sourceId))
        setSourceId(fields.sourceId);
      setAnnotation({
        trigger: fields.trigger ?? '',
        action: fields.action ?? '',
        exception: fields.exception ?? '',
      });
      setRevisionKind(fields.revisionKind === 'evolution' ? 'evolution' : 'correction');
    },
  );

  useEffect(() => {
    if (!dirty && !busy) return;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    const intercept = (event: MouseEvent) => {
      const target = (event.target as HTMLElement).closest<HTMLElement>(
        'nav button, nav a, [role="tab"]',
      );
      if (!target || allowNavigation.current) return;
      event.preventDefault();
      event.stopPropagation();
      if (busy) return;
      pendingNavigation.current = target;
      setConfirmExit(true);
    };
    window.addEventListener('beforeunload', beforeUnload);
    document.addEventListener('click', intercept, true);
    return () => {
      window.removeEventListener('beforeunload', beforeUnload);
      document.removeEventListener('click', intercept, true);
    };
  }, [dirty, busy]);
  const runMutation = async (
    action: () => void | false | Promise<void | false>,
    done?: () => void,
  ) => {
    if (busy) return;
    setBusy(true);
    setSaveError('');
    try {
      if ((await action()) !== false) done?.();
    } catch {
      setSaveError(
        language === 'zh'
          ? '操作失败，请重试；输入已保留。'
          : 'Could not save. Your input is retained. Please retry.',
      );
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (!displayFirst || !managementOpen) return;
    const frame = requestAnimationFrame(() => editorTextareaRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [displayFirst, managementOpen, editingPrincipleId]);

  useEffect(() => {
    const shouldRestoreFocus = displayFirst && wasManagementOpenRef.current && !managementOpen;
    wasManagementOpenRef.current = managementOpen;
    if (!shouldRestoreFocus || activeId || lastSavedId) return;
    const frame = requestAnimationFrame(() => managementButtonRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [displayFirst, managementOpen, activeId, lastSavedId]);

  const resetDraft = () => {
    setVisibilityOverride(null);
    setSaveError('');
    setRevisionKind('correction');
    setSourceId('');
    setAnnotationOpen(false);
    setEditingPrinciple(undefined);
    setEditingPrincipleText('');
    setNewPrincipleText('');
    setAnnotation({ trigger: '', action: '' });
  };

  const closeManagement = () => {
    if (practiceReflectionContext) onPracticeReflectionContextDismiss?.();
    void draft.clear().then((ok) => {
      if (!ok)
        setSaveError(
          language === 'zh'
            ? '草稿清理失败，请检查后再提交。'
            : 'Draft cleanup failed. Check before resubmitting.',
        );
    });
    resetDraft();
    setManagementOpen(!displayFirst);
    if (displayFirst) onManagementChange?.(false);
  };

  const requestCloseManagement = () => {
    if (busy) return;
    if (dirty) {
      pendingNavigation.current = null;
      setConfirmExit(true);
      return;
    }
    closeManagement();
  };

  const editorText = editingPrinciple ? editingPrincipleText : newPrincipleText;
  const editorOverLimit = editorText.length > PRINCIPLE_MAX_LENGTH;
  const allTags = Array.from(
    new Set([
      ...EVENT_TAGS.filter((tag) => tag !== '自定义锚点'),
      ...principles.flatMap((principle) => principle.tags ?? []),
    ]),
  ).sort((a, b) => {
    const aIndex = EVENT_TAGS.indexOf(a);
    const bIndex = EVENT_TAGS.indexOf(b);
    if (aIndex >= 0 && bIndex >= 0) return aIndex - bIndex;
    if (aIndex >= 0) return -1;
    if (bIndex >= 0) return 1;
    return a.localeCompare(b, language);
  });
  const visiblePrinciples = current.filter((principle) =>
    selectedSection === ALL_SECTION
      ? true
      : selectedSection === UNCATEGORIZED_SECTION
        ? !principle.tags?.length
        : principle.tags?.includes(selectedSection),
  );
  const years = Array.from(new Set(visiblePrinciples.map((p) => p.year))).sort((a, b) => b - a);

  return {
    visibility,
    setVisibilityOverride,
    sources,
    sourceId,
    setSourceId,
    onOpenFutureAction,
    language,
    t,
    principles,
    onAddPrinciple,
    onDeletePrinciple,
    onUpdatePrinciple,
    onRevisePrinciple,
    displayFirst,
    onManagementChange,
    practiceReflectionContext,
    onPracticeReflectionContextDismiss,
    emptyReason,
    newPrincipleText,
    setNewPrincipleText,
    annotationOpen,
    setAnnotationOpen,
    annotation,
    setAnnotation,
    selectedSection,
    setSelectedSection,
    managementOpen,
    setManagementOpen,
    editingPrincipleId,
    setEditingPrinciple,
    editingPrincipleText,
    setEditingPrincipleText,
    revisionKind,
    setRevisionKind,
    busy,
    setBusy,
    saveError,
    setSaveError,
    deletingId,
    pendingDeletion,
    setPendingDeletion,
    changedElsewhere,
    confirmExit,
    setConfirmExit,
    editorTextareaRef,
    managementButtonRef,
    wasManagementOpenRef,
    pendingNavigation,
    allowNavigation,
    dirty,
    runMutation,
    closeManagement,
    requestCloseManagement,
    editingPrinciple,
    editorText,
    editorOverLimit,
    allTags,
    draftFailed: draft.failed,
    activeId,
    setActiveId,
    lastSavedId,
    setLastSavedId,
    onPrincipleSaved,
    visiblePrinciples,
    years,
  };
};
