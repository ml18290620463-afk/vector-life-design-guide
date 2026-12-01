import type { ActionDraftContext } from '../../types/future';
import { useAIVisibilityChoice } from '../../components/AIVisibilityDialog';
import { useEffect, useState, useRef } from 'react';
import type { Language, Principle, PrincipleApplication, Theme } from '../../types';
import type { PrincipleRevisionKind } from '../../services/principleRevision';
import { currentPrinciples } from '../../services/principleRevision';
import type { TranslationDictionary } from '../../i18n/translations';
import { EVENT_TAGS } from '../now/constants/tags';
import type { PracticeReflectionContext } from '../../types/future';

export interface ArchivePrinciplesViewProps {
  onOpenFutureAction?: (context: ActionDraftContext) => void;
  theme: Theme;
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
  ) => void | Promise<void>;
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

const PRINCIPLE_MAX_LENGTH = 120;
const UNCATEGORIZED_SECTION = '__uncategorized__';
const ALL_SECTION = '__all__';
type PrincipleSection = 'extract' | typeof ALL_SECTION | string;


export const useArchivePrinciples = ({
  onOpenFutureAction,
  theme,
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
  const [newPrincipleText, setNewPrincipleText] = useState('');
  const [annotationOpen, setAnnotationOpen] = useState(false);
  const [annotation, setAnnotation] = useState<PrincipleApplication>({ trigger: '', action: '' });
  const [selectedSection, setSelectedSection] = useState<PrincipleSection>(
    displayFirst ? ALL_SECTION : 'extract',
  );
  const [managementOpen, setManagementOpen] = useState(!displayFirst);
  const [editingPrincipleId, setEditingPrincipleId] = useState<string | null>(null);
  const [editingPrincipleText, setEditingPrincipleText] = useState('');
  const [revisionKind, setRevisionKind] = useState<PrincipleRevisionKind>('correction');

  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmExit, setConfirmExit] = useState(false);
  const editorTextareaRef = useRef<HTMLTextAreaElement>(null);
  const managementButtonRef = useRef<HTMLButtonElement>(null);
  const wasManagementOpenRef = useRef(managementOpen);
  const pendingNavigation = useRef<HTMLElement | null>(null);
  const allowNavigation = useRef(false);
  const dirty = Boolean(
    newPrincipleText.trim() ||
    annotation.trigger !==
      (principles.find((p) => p.id === editingPrincipleId)?.application?.trigger ?? '') ||
    (annotation.exception ?? '') !==
      (principles.find((p) => p.id === editingPrincipleId)?.application?.exception ?? '') ||
    annotation.action !==
      (principles.find((p) => p.id === editingPrincipleId)?.application?.action ?? '') ||
    (editingPrincipleId &&
      editingPrincipleText !== principles.find((p) => p.id === editingPrincipleId)?.text),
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
    if (!shouldRestoreFocus) return;
    const frame = requestAnimationFrame(() => managementButtonRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [displayFirst, managementOpen]);

  const closeManagement = () => {
    setAnnotationOpen(false);
    setManagementOpen(false);
    setEditingPrincipleId(null);
    setEditingPrincipleText('');
    setNewPrincipleText('');
    setAnnotation({ trigger: '', action: '' });
    onManagementChange?.(false);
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

  const visibilityChoice = useAIVisibilityChoice(language, 'principle');
  const editingPrinciple = editingPrincipleId
    ? principles.find((principle) => principle.id === editingPrincipleId)
    : undefined;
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
  const visiblePrinciples = currentPrinciples(principles).filter((principle) =>
    selectedSection === ALL_SECTION
      ? true
      : selectedSection === UNCATEGORIZED_SECTION
        ? !principle.tags?.length
        : principle.tags?.includes(selectedSection),
  );
  const years = Array.from(new Set(visiblePrinciples.map((p) => p.year))).sort((a, b) => b - a);

  return { onOpenFutureAction, theme, language, t, principles, onAddPrinciple, onDeletePrinciple, onUpdatePrinciple, onRevisePrinciple, displayFirst, onManagementChange, practiceReflectionContext, onPracticeReflectionContextDismiss, emptyReason, newPrincipleText, setNewPrincipleText, annotationOpen, setAnnotationOpen, annotation, setAnnotation, selectedSection, setSelectedSection, managementOpen, setManagementOpen, editingPrincipleId, setEditingPrincipleId, editingPrincipleText, setEditingPrincipleText, revisionKind, setRevisionKind, busy, setBusy, saveError, setSaveError, deletingId, setDeletingId, confirmExit, setConfirmExit, editorTextareaRef, managementButtonRef, wasManagementOpenRef, pendingNavigation, allowNavigation, dirty, runMutation, closeManagement, requestCloseManagement, visibilityChoice, editingPrinciple, editorText, editorOverLimit, allTags, visiblePrinciples, years };
};
