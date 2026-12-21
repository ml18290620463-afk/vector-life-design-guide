import { useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import type { DiaryEntry, Language } from '../../types';
import { MobilePastTimelineEntry } from '../mobile/MobilePastTimelineEntry';
import '../../styles/lazy/past.css';
import './PrincipleWorkspace.css';

export default function SourceReader({
  entry,
  language,
  close,
  revoke,
}: {
  entry: DiaryEntry;
  language: Language;
  close: () => void;
  revoke?: () => Promise<void>;
}) {
  const [confirm, setConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const zh = language === 'zh';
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
        {revoke && (
          <button
            type="button"
            className="reader-revoke"
            disabled={saving}
            onClick={() => setConfirm(!confirm)}
          >
            {zh ? '可见范围' : 'Visibility'}
          </button>
        )}
      </header>
      {confirm && revoke && (
        <div className="reader-access">
          <button
            type="button"
            disabled={saving}
            onClick={async () => {
              setSaving(true);
              setFailed(false);
              try {
                await revoke();
                close();
              } catch {
                setFailed(true);
                setSaving(false);
              }
            }}
          >
            {zh ? '撤回原文和全部补充的授权' : 'Revoke access to entry and all additions'}
          </button>
          {failed && <p role="alert">{zh ? '未保存，请重试' : 'Not saved. Retry.'}</p>}
        </div>
      )}
      <div className="mobile-past-timeline">
        <MobilePastTimelineEntry
          initialExpanded
          entry={{
            ...entry,
            supplements: entry.supplements?.filter(
              (s) => !s.isEncrypted && s.createdAt <= Date.now(),
            ),
          }}
          language={language}
        />
      </div>
    </dialog>
  );
}
