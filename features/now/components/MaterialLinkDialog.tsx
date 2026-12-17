import { useLayoutEffect, useRef, useState } from 'react';
import { useAvatarLanguage } from '../../../hooks/useSharedLanguage';
import { SilkButton } from '../../../components/silk/SilkButton';
import { normalizeWebMaterialUrl } from '../../../lib/materialPersistence';

export interface MaterialLinkEdit {
  id?: string;
  url: string;
  opener: HTMLButtonElement | null;
}

export function MaterialLinkDialog({
  edit,
  linkError,
  disabled,
  onError,
  onSubmit,
  onClose,
}: {
  edit: MaterialLinkEdit;
  linkError: string;
  disabled: boolean;
  onError: (message: string) => void;
  onSubmit: (url: string) => void;
  onClose: () => void;
}) {
  const { t } = useAvatarLanguage();
  const [linkValue, setLinkValue] = useState(edit.url);
  const linkDialog = useRef<HTMLDialogElement>(null);
  const linkInput = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    const node = linkDialog.current;
    node?.showModal();
    linkInput.current?.focus();
    return () => {
      node?.close();
      // The add-link menu is gone, but its trigger is still on the page.
      if (edit.opener?.isConnected) edit.opener.focus({ preventScroll: true });
    };
  }, [edit]);
  const submitLink = () => {
    if (disabled) return;
    const url = normalizeWebMaterialUrl(linkValue);
    if (!url) {
      onError(t('请输入有效的网页链接', 'Enter a valid web link.'));
      linkInput.current?.focus();
      return;
    }
    onSubmit(url);
  };

  return (
    <dialog
      ref={linkDialog}
      className="silk-modal now-exit-dialog now-link-dialog"
      aria-labelledby="now-link-title"
      onCancel={onClose}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submitLink();
        }}
      >
        <h2 id="now-link-title">
          {edit.id ? t('替换链接', 'Replace link') : t('添加链接', 'Add link')}
        </h2>
        <label htmlFor="now-link-url" className="sr-only">
          {t('网页链接', 'Web link')}
        </label>
        <input
          id="now-link-url"
          ref={linkInput}
          type="text"
          inputMode="url"
          autoComplete="url"
          autoCapitalize="none"
          spellCheck={false}
          aria-invalid={Boolean(linkError)}
          aria-describedby={linkError ? 'now-link-error' : undefined}
          placeholder="example.com"
          value={linkValue}
          onChange={(event) => {
            onError('');
            setLinkValue(event.target.value);
          }}
        />
        {linkError && (
          <p role="alert" id="now-link-error">
            {linkError}
          </p>
        )}
        <div className="now-exit-dialog__actions">
          <SilkButton type="submit" disabled={disabled}>
            {t('确定', 'Confirm')}
          </SilkButton>
          <SilkButton variant="ghost" onClick={onClose}>
            {t('取消', 'Cancel')}
          </SilkButton>
        </div>
      </form>
    </dialog>
  );
}
