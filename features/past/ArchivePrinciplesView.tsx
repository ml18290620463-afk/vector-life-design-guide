import { useEditorViewport } from '../../hooks/useEditorViewport';
import React, { useEffect, useRef } from 'react';

import { useArchivePrinciples, type ArchivePrinciplesViewProps } from './useArchivePrinciples';
import { PrincipleLibraryHeader } from './PrincipleLibraryHeader';
import { PrincipleEditorPanel } from './PrincipleEditorPanel';
import { PrincipleLibraryList } from './PrincipleLibraryList';
function PrincipleEditorSurface({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEditorViewport(ref, open);
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    ref.current?.showModal();
    return () => {
      document.body.style.overflow = overflow;
      if (opener?.isConnected) opener.focus();
    };
  }, [open]);
  return open ? (
    <dialog
      ref={ref}
      className="principle-editor-screen"
      aria-label="书写原则"
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onClose();
      }}
    >
      {children}
    </dialog>
  ) : (
    <>{children}</>
  );
}


export const ArchivePrinciplesView: React.FC<ArchivePrinciplesViewProps> = (props) => {
  const model = useArchivePrinciples(props);
  const { displayFirst, managementOpen, requestCloseManagement, visibilityChoice } = model;
  return (
    <PrincipleEditorSurface open={displayFirst && managementOpen} onClose={requestCloseManagement}>
      {visibilityChoice.dialog}
      <div className={displayFirst && managementOpen ? 'principle-editor-canvas animate-in fade-in duration-300' : `mobile-principles-view animate-in fade-in slide-in-from-bottom-4 duration-700 ${displayFirst ? 'mobile-principles-view--result-first' : ''}`}>
        <PrincipleLibraryHeader model={model} />
        <PrincipleEditorPanel model={model} />
        <PrincipleLibraryList model={model} />
      </div>
    </PrincipleEditorSurface>
  );
};
