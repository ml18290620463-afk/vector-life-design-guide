import { FutureModal } from './FutureNavigation';
import { futureCopy } from './futureCopy';

export function FutureConfirmModal({
  open,
  message,
  notice,
  busy,
  language,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  message: string;
  notice: string;
  busy: boolean;
  language: 'zh' | 'en';
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const c = futureCopy[language];
  if (!open) return null;
  return (
    <FutureModal
      open
      title={c.remove}
      className="future-editor-modal future-confirm-modal"
      onClose={() => {
        if (!busy) onCancel();
      }}
    >
      <div className="future-confirm-body">
        <p>{message}</p>
        {notice && <p role="alert">{notice}</p>}
        <div className="future-editor-buttons">
          <button type="button" data-cancel disabled={busy} onClick={onCancel}>
            {c.cancel}
          </button>
          <button
            type="button"
            className="future-danger-confirm"
            disabled={busy}
            onClick={onConfirm}
          >
            {c.remove}
          </button>
        </div>
      </div>
    </FutureModal>
  );
}
