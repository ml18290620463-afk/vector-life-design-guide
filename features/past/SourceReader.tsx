import { useLayoutEffect, useRef } from 'react';
import { ChevronLeft } from 'lucide-react';
import type { DiaryEntry, Language } from '../../types';
import { MobilePastTimelineEntry } from '../mobile/MobilePastTimelineEntry';
import '../../styles/lazy/past.css';
import './PrincipleWorkspace.css';

export default function SourceReader({
  entry,
  language,
  close,
}: {
  entry: DiaryEntry;
  language: Language;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const view = dialog.current!;
    const opener = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    view.showModal();
    return () => {
      view.close();
      document.body.style.overflow = overflow;
      if (opener instanceof HTMLElement && opener.isConnected)
        opener.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className="vector-source-reader"
      aria-labelledby="vector-source-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <header>
        <button type="button" onClick={close} aria-label={language === 'zh' ? '返回' : 'Back'}>
          <ChevronLeft size={19} />
        </button>
        <h2 id="vector-source-title">{language === 'zh' ? '原记录' : 'Original entry'}</h2>
      </header>
      <div className="mobile-past-timeline">
        <MobilePastTimelineEntry initialExpanded entry={entry} language={language} />
      </div>
    </dialog>
  );
}
