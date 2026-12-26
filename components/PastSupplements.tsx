import type { PastSupplementsProps } from './PastSupplements.types';

import { PastEntryExcerpt } from './PastEntryExcerpt';
import { PenLine, Trash2, ChevronLeft, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { formatEntryDateTime } from '../lib/dateFormat';
import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { get } from '../services/accountIdb';
import { supplementDraftKey } from '../services/privateDraftKey';
import {
  replaceSupplementDraft,
  SupplementSourceDeleted,
  type SupplementDraft,
} from '../services/supplementDraft';

import { SilkModal } from './silk/SilkModal';
import { SilkButton } from './silk/SilkButton';
import { generateSecureId } from '../services/idGenerator';
import { SecurityService } from '../services/securityService';
import { EntryConsentConflict } from '../services/entryIntegrity';
import { refreshLocalVault } from '../services/vaultTransaction';
import { useEditorViewport } from '../hooks/useEditorViewport';
import { useBeforeVaultLock } from '../hooks/useVaultLock';

export function PastSupplements({
  entry,
  language,
  onAppend,
  onChangeAIVisibility,
  draftPassword,
  revealedId,
  fullHistory = false,
  hideTrigger = false,
  openRequest = 0,
  visibilityOnly,
  quote,
  onDraftChange,
  onReturn,
}: PastSupplementsProps) {
  const [editor, setEditor] = useState<'supplement' | 'visibility' | null>(null);
  const [allowAI, setAllowAI] = useState(false);
  const currentlyAllowed = entry.aiVisibility === 'allowed';
  // A new revocation must also apply to drafts already open on this record.
  useLayoutEffect(() => {
    if (!currentlyAllowed) setAllowAI(false);
  }, [currentlyAllowed, entry.aiConsentAt]);
  const appending = editor === 'supplement';
  const [discarding, setDiscarding] = useState(false);
  const scopeId = useId();
  const backdrop = useRef<HTMLElement | null>(null);
  const bindBackdrop = React.useCallback((form: HTMLFormElement | null) => {
    backdrop.current = form?.closest<HTMLElement>('.silk-modal-backdrop') ?? null;
  }, []);
  useEditorViewport(backdrop, editor !== null);
  const keepEditing = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (discarding) keepEditing.current?.focus({ preventScroll: true });
  }, [discarding]);
  const field = useRef<HTMLTextAreaElement>(null);
  const [useQuote, setUseQuote] = useState(false);
  const [content, setContent] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // A disabled submit button loses keyboard focus during the storage write.
  // Restore it on an explicit failure only. Autosave must never interrupt typing.
  const retrySave = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!busy && retrySave.current) {
      retrySave.current.focus();
      retrySave.current = null;
    }
  }, [busy, error]);
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    if (!appending || !restored) return;
    const timer = window.setTimeout(() => setRestored(false), 3000);
    return () => window.clearTimeout(timer);
  }, [appending, restored]);
  const [cleanupError, setCleanupError] = useState(false);
  const match = entry.supplements?.find((item) => item.id === revealedId);
  const latest = match ? [match] : entry.supplements?.slice(-1);
  const previews = hideTrigger && !fullHistory ? latest : entry.supplements;
  const submission = useRef('');
  const pending = useRef(false);
  const existingIds = useRef(entry.supplements);
  useLayoutEffect(() => {
    existingIds.current = entry.supplements;
  }, [entry.supplements]);
  const draftVersion = useRef(0);
  const draftWrites = useRef<Promise<unknown>>(Promise.resolve());
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [draftBlocked, setDraftBlocked] = useState(false);
  const draftDirty = useRef(false);
  const draftKey = supplementDraftKey(entry.id);
  const draftSnapshot = useRef<SupplementDraft | undefined>(undefined);
  const forkOnEdit = useRef(false);
  const reloadOnClose = useRef(false);
  const [draftRefresh, setDraftRefresh] = useState(0);
  useEffect(() => {
    let active = true;
    ++draftVersion.current;
    setDraftLoaded(false);
    draftDirty.current = false;
    draftSnapshot.current = undefined;
    forkOnEdit.current = false;
    reloadOnClose.current = false;
    setDraftBlocked(false);
    setContent('');
    submission.current = '';
    setRestored(false);
    void get<SupplementDraft>(draftKey)
      .then(async (draft) => {
        if (!active) return;
        draftSnapshot.current = draft;
        if (
          !draft ||
          (draft.supplementId &&
            existingIds.current?.some((item) => item.id === draft.supplementId))
        ) {
          setDraftLoaded(true);
          return;
        }
        if (draft.encrypted && !draftPassword) {
          setDraftBlocked(true);
          return;
        }
        try {
          const restoredText = draft.encrypted
            ? await SecurityService.decrypt(draft.content, draftPassword!)
            : draft.content;
          if (active) {
            submission.current = draft.supplementId || submission.current;
            forkOnEdit.current = true;
            setContent(restoredText);
            setRestored(true);
          }
        } catch {
          if (active) setDraftBlocked(true);
          return;
        }
        if (active) setDraftLoaded(true);
      })
      .catch(() => {
        if (active) setDraftBlocked(true);
      });
    return () => {
      active = false;
    };
  }, [draftKey, draftPassword, draftRefresh]);
  const zh = language === 'zh';
  const copy = (chinese: string, english: string) => (zh ? chinese : english);
  // A selected excerpt is only a suggestion until the user types. Existing drafts win.
  const prefix = quote ? (zh ? '「' + quote + '」' : '“' + quote + '”') : '';
  const writing =
    appending && draftLoaded && useQuote && prefix && !content ? prefix + '\n' : content;
  const conflictNotice = copy(
    '这条记录已更新，请重新确认可见范围。',
    'This entry changed. Review access again.',
  );
  const persistDraft = React.useCallback(
    async (text: string, version: number) => {
      const supplementId = submission.current;
      const write = draftWrites.current
        .catch(() => undefined)
        .then(async () => {
          if (version !== draftVersion.current) return;
          let next: SupplementDraft | undefined;
          if (text.trim()) {
            const stored = draftPassword
              ? await SecurityService.encrypt(text, draftPassword)
              : text;
            if (version !== draftVersion.current) return;
            next = {
              content: stored,
              encrypted: Boolean(draftPassword),
              supplementId,
            };
          }
          if (!(await replaceSupplementDraft(entry.id, draftSnapshot.current, next))) {
            if (!next) {
              // The local text was cleared. Leave a newer remote draft intact
              // without blocking Close or replacing the current input.
              if (version === draftVersion.current) {
                draftDirty.current = false;
                reloadOnClose.current = true;
              }
              return true;
            }
            if (version === draftVersion.current)
              setError(
                zh
                  ? '其他页面已更新草稿。本页文字可直接保存为补充。'
                  : 'Another tab updated this draft. You can still save this text as a supplement.',
              );
            return false;
          }
          draftSnapshot.current = next;
          if (version === draftVersion.current) draftDirty.current = false;
        });
      draftWrites.current = write;
      try {
        return (await write) !== false;
      } catch (reason) {
        if (reason instanceof SupplementSourceDeleted) {
          if (version === draftVersion.current)
            setError(
              zh
                ? '原记录已删除，请先复制本页文字。'
                : 'Entry deleted. Copy your text before closing.',
            );
          return false;
        }
        if (version === draftVersion.current)
          setError(
            zh
              ? '草稿保存失败，请保留此窗口并重试。'
              : 'Could not store the draft. Keep this window open and retry.',
          );
        return false;
      }
    },
    [entry.id, draftPassword, zh],
  );
  const clearOwnDraft = async () => {
    if (!(await replaceSupplementDraft(entry.id, draftSnapshot.current))) {
      setDraftRefresh((n) => n + 1);
    }
    draftSnapshot.current = undefined;
    forkOnEdit.current = false;
  };
  useEffect(() => {
    if (!draftLoaded || !draftDirty.current || busy) return;
    const version = ++draftVersion.current;
    const timer = window.setTimeout(() => void persistDraft(content, version), 350);
    return () => window.clearTimeout(timer);
  }, [content, draftLoaded, busy, persistDraft]);
  useLayoutEffect(() => {
    if (appending && draftLoaded) {
      const input = field.current;
      input?.focus({ preventScroll: true });
      if (input && useQuote) input.setSelectionRange(input.value.length, input.value.length);
    }
  }, [appending, draftLoaded, useQuote]);
  useLayoutEffect(() => {
    if (!appending || !field.current || window.CSS?.supports?.('field-sizing', 'content')) return;
    const input = field.current;
    input.style.height = 'auto';
    input.style.height = input.scrollHeight + input.offsetHeight - input.clientHeight + 'px';
  }, [appending, writing]);

  const openEditor = (mode: 'supplement' | 'visibility') => {
    if (pending.current) return;
    setUseQuote(Boolean(quote && !content));
    if (mode === 'supplement') {
      submission.current ||= generateSecureId('supplement');
      if (content.trim()) setRestored(true);
    }
    setDiscarding(false);
    setAllowAI(currentlyAllowed);
    setError('');
    setEditor(mode);
  };
  const closeEditor = async () => {
    if (pending.current) return;
    if (discarding) {
      setDiscarding(false);
      field.current?.focus();
      return;
    }
    if (appending && draftDirty.current) {
      pending.current = true;
      setBusy(true);
      const ok = await persistDraft(content, ++draftVersion.current);
      pending.current = false;
      setBusy(false);
      if (!ok) return;
    }
    if (reloadOnClose.current) setDraftRefresh((n) => n + 1);
    if (content.trim()) forkOnEdit.current = true;
    setEditor(null);
    onReturn?.();
  };
  const discardDraft = async () => {
    if (pending.current || !draftLoaded) return;
    pending.current = true;
    setBusy(true);
    ++draftVersion.current;
    try {
      await draftWrites.current.catch(() => undefined);
      await clearOwnDraft();
      draftDirty.current = false;
      submission.current = '';
      setRestored(false);
      setContent('');
      setEditor(null);
      onReturn?.();
    } catch {
      setError(zh ? '草稿未能清除，请重试。' : 'Could not discard the draft. Try again.');
    } finally {
      setBusy(false);
      pending.current = false;
    }
  };
  const hasContent = content.trim().length > 0;
  useEffect(() => {
    if (!editor) onDraftChange?.(draftLoaded && hasContent);
  }, [editor, draftLoaded, hasContent, onDraftChange]);
  const visibilityChanged = allowAI !== currentlyAllowed;
  const permissionOnly = !appending || !hasContent;
  const access = copy('允许分身参考', 'Allow Avatar reference');
  const scope = copy('原文和全部补充', 'Entry and all additions');
  useBeforeVaultLock(async () => {
    // A lock may arrive from another tab before the autosave timer fires.
    // Save only text. A visibility change still requires explicit confirmation.
    if (pending.current) return false;
    if (draftDirty.current) {
      if (!draftLoaded || !(await persistDraft(content, ++draftVersion.current))) return false;
    } else {
      await draftWrites.current;
    }
    return !visibilityChanged;
  }, editor !== null);
  // Wait for a possible draft before deciding what the button will save.
  const canSave =
    (!appending || (draftLoaded && (!prefix || content.trim() !== prefix))) &&
    (permissionOnly ? Boolean(onChangeAIVisibility && visibilityChanged) : Boolean(onAppend));
  const saveLabel =
    !appending || (permissionOnly && visibilityChanged)
      ? copy('保存权限', 'Save access')
      : copy('保存', 'Save');
  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending.current || discarding || !canSave) return;
    pending.current = true;
    setBusy(true);
    setError('');
    const form = event.currentTarget;
    const choice = allowAI ? 'allowed' : 'private';
    try {
      let added: string | undefined;
      if (appending && hasContent && onAppend) {
        submission.current ||= generateSecureId('supplement');
        await onAppend(entry.id, content, submission.current, choice);
        added = submission.current;
        ++draftVersion.current;
        draftDirty.current = false;
        await draftWrites.current.catch(() => undefined);
        // The append has committed. A cleanup error must never trigger another append.
        try {
          await clearOwnDraft();
          setCleanupError(false);
        } catch {
          setCleanupError(true);
        }
        submission.current = '';
        setRestored(false);
        setContent('');
      } else if (onChangeAIVisibility) {
        await onChangeAIVisibility(entry.id, choice);
      }
      setEditor(null);
      onReturn?.(added);
    } catch (cause) {
      if (cause instanceof EntryConsentConflict) {
        setAllowAI(false);
        refreshLocalVault();
        setError(conflictNotice);
        retrySave.current = appending
          ? field.current
          : form.querySelector('input[type="checkbox"]');
        return;
      }
      retrySave.current = form.querySelector<HTMLButtonElement>('button[type="submit"]');
      const outOfSpace = cause instanceof Error && cause.name === 'QuotaExceededError';
      const fallback = copy('保存失败，请重试', 'Save failed. Retry.');
      setError(
        outOfSpace
          ? copy('本机空间不足，请腾出空间后重试。', 'Storage full. Free up space and retry.')
          : cause instanceof Error
            ? cause.message
            : fallback,
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const lastOpenRequest = useRef(openRequest);
  const openEditorRef = useRef(openEditor);
  useLayoutEffect(() => {
    openEditorRef.current = openEditor;
  });
  // Mount the editor and its Escape handler before the detail view paints as closed.
  useLayoutEffect(() => {
    if (openRequest > lastOpenRequest.current) {
      lastOpenRequest.current = openRequest;
      openEditorRef.current(onAppend && !visibilityOnly ? 'supplement' : 'visibility');
    }
  }, [openRequest, onAppend, visibilityOnly]);
  return (
    <div className="past-supplements">
      {previews?.map((item) => (
        <section key={item.id} data-supplement-id={item.id} className="past-supplement">
          <time dateTime={new Date(item.createdAt).toISOString()}>
            {zh ? '补充 · ' : 'Supplement · '}
            {formatEntryDateTime(item.createdAt, language)}
          </time>
          <p>{item.content}</p>
        </section>
      ))}
      {!hideTrigger && (
        <div className="past-supplements__actions">
          {onAppend && (
            <button
              type="button"
              className="past-supplements__open past-supplements__open--append"
              aria-haspopup="dialog"
              onClick={() => openEditor('supplement')}
            >
              <PenLine size={15} aria-hidden="true" />
              {zh ? '补充' : 'Add supplement'}
            </button>
          )}
          {!onAppend && onChangeAIVisibility && (
            <button
              type="button"
              className="past-supplements__open"
              aria-haspopup="dialog"
              disabled={busy}
              onClick={() => openEditor('visibility')}
            >
              {copy('可见范围', 'Visibility')}
            </button>
          )}
        </div>
      )}
      {cleanupError && (
        <p role="status">
          {zh ? '已保存补充，旧草稿暂未清理。' : 'Saved. The old draft could not be cleared.'}
        </p>
      )}
      {editor &&
        createPortal(
          <SilkModal
            dismissOnBackdrop
            handleSystemClose
            open
            className={
              appending ? 'past-entry-editor past-entry-editor--supplement' : 'past-entry-editor'
            }
            onClose={closeEditor}
            title={
              appending ? (zh ? '补充经历' : 'Add supplement') : zh ? '可见范围' : 'Visibility'
            }
          >
            <form ref={bindBackdrop} onSubmit={save} lang={zh ? 'zh' : 'en'}>
              <div className="past-entry-editor__tools">
                {appending && hasContent && !discarding && (
                  <button
                    type="button"
                    title={zh ? '放弃草稿' : 'Discard draft'}
                    aria-label={zh ? '放弃草稿' : 'Discard draft'}
                    disabled={busy}
                    onClick={() => setDiscarding(true)}
                  >
                    <Trash2 aria-hidden="true" size={16} strokeWidth={1.6} />
                  </button>
                )}
                <button
                  type="button"
                  className="past-entry-editor__close"
                  aria-label={zh ? '关闭' : 'Close'}
                  data-cancel={appending ? undefined : true}
                  disabled={busy}
                  onClick={closeEditor}
                >
                  <ChevronLeft
                    className="past-reading__back"
                    size={21}
                    strokeWidth={1.6}
                    aria-hidden="true"
                  />
                  <X className="past-reading__close" aria-hidden="true" size={19} />
                </button>
              </div>
              <PastEntryExcerpt
                entry={entry}
                language={language}
                restored={appending && restored && !discarding}
              />
              {appending && (
                <>
                  <label className="past-entry-editor__writing">
                    <textarea
                      ref={field}
                      data-initial-focus
                      aria-label={zh ? '补充内容' : 'Supplement content'}
                      placeholder={zh ? '写下补充或更正…' : 'Add a note or correction…'}
                      value={writing}
                      rows={2}
                      readOnly={busy || discarding}
                      disabled={!draftLoaded}
                      onChange={(event) => {
                        setUseQuote(false);
                        if (forkOnEdit.current) {
                          submission.current = generateSecureId('supplement');
                          forkOnEdit.current = false;
                        }
                        draftDirty.current = true;
                        setRestored(false);
                        setError('');
                        setContent(event.target.value);
                      }}
                    />
                  </label>
                  {draftBlocked && (
                    <p role="alert">
                      {zh
                        ? '暂时无法读取草稿，请解锁后重试。'
                        : 'Draft unavailable. Unlock and retry.'}
                    </p>
                  )}
                </>
              )}
              {error && <p role="alert">{error}</p>}
              {discarding ? (
                <div className="past-entry-editor__discard">
                  <p>
                    {zh
                      ? '放弃这份文字草稿？原记录不会改变。'
                      : 'Discard this draft? Your entry will stay unchanged.'}
                  </p>
                  <div className="past-entry-editor__actions">
                    <button
                      ref={keepEditing}
                      type="button"
                      className="silk-button silk-button--ghost"
                      disabled={busy}
                      onClick={closeEditor}
                    >
                      {zh ? '继续编辑' : 'Keep editing'}
                    </button>
                    <SilkButton variant="danger" disabled={busy} onClick={discardDraft}>
                      {zh ? '确认放弃' : 'Discard'}
                    </SilkButton>
                  </div>
                </div>
              ) : (
                <div className="past-entry-editor__decision">
                  {appending ? (
                    currentlyAllowed && (
                      <button
                        type="button"
                        className="supplement-access"
                        disabled={busy || !draftLoaded}
                        aria-pressed={allowAI}
                        title={
                          allowAI
                            ? copy(
                                '撤回原文和全部补充的授权',
                                'Revoke access to entry and all additions',
                              )
                            : copy('撤销更改', 'Undo change')
                        }
                        onClick={() => {
                          setAllowAI(!allowAI);
                          if (error === conflictNotice) setError('');
                        }}
                      >
                        {allowAI
                          ? access
                          : copy('保存时撤回整条授权 · 撤销', 'Revoke entry access on save · Undo')}
                      </button>
                    )
                  ) : (
                    <label className="past-entry-editor__visibility-choice">
                      <input
                        type="checkbox"
                        checked={allowAI}
                        aria-label={access}
                        aria-describedby={scopeId}
                        disabled={busy}
                        onChange={(event) => {
                          setAllowAI(event.target.checked);
                          if (error === conflictNotice) setError('');
                        }}
                      />
                      <span className="past-entry-editor__switch" aria-hidden="true" />
                      <span className="past-entry-editor__scope">
                        <span>{access}</span>
                        <small id={scopeId}>
                          {scope}
                          {visibilityChanged &&
                            copy('。已发送的内容无法撤回。', '. Sent data cannot be recalled.')}
                        </small>
                      </span>
                    </label>
                  )}
                  <div className="past-entry-editor__actions">
                    <SilkButton type="submit" disabled={busy || !canSave}>
                      {busy ? (zh ? '保存中…' : 'Saving…') : saveLabel}
                    </SilkButton>
                  </div>
                </div>
              )}
            </form>
          </SilkModal>,
          document.body,
        )}
    </div>
  );
}
