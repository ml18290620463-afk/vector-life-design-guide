import { useEditorViewport } from '../../hooks/useEditorViewport';
import React, { useEffect, useRef } from 'react';

import { useArchivePrinciples, type ArchivePrinciplesViewProps } from './useArchivePrinciples';
import { PrincipleLibraryHeader } from './PrincipleLibraryHeader';
import { PrincipleEditorPanel } from './PrincipleEditorPanel';
import { PrincipleLibraryList } from './PrincipleLibraryList';
import './PrincipleWorkspace.css';

function PrincipleEditorSurface({
  label,
  open,
  onClose,
  children,
}: {
  label: string;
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
      aria-label={label}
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

export const ArchivePrinciplesView: React.FC<
  ArchivePrinciplesViewProps & { actionsHost?: HTMLElement | null }
> = ({ actionsHost, ...props }) => {
  const model = useArchivePrinciples(props);
  const { displayFirst, managementOpen, requestCloseManagement } = model;
  return (
    <PrincipleEditorSurface
      label={model.language === 'zh' ? '书写原则' : 'Write a principle'}
      open={displayFirst && managementOpen}
      onClose={requestCloseManagement}
    >
      <div
        className={
          displayFirst && managementOpen
            ? 'principle-editor-canvas motion-safe:animate-in motion-safe:fade-in duration-150'
            : `mobile-principles-view motion-safe:animate-in motion-safe:fade-in duration-150 ${displayFirst ? 'mobile-principles-view--result-first' : ''}`
        }
      >
        <PrincipleLibraryHeader model={model} actionsHost={actionsHost} />
        <PrincipleEditorPanel model={model} />
        <PrincipleLibraryList model={model} />
      </div>
    </PrincipleEditorSurface>
  );
};
