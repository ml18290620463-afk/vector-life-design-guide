import { AIVisibleIcon, PrivateVisibilityIcon } from './PrivateVisibilityIcon';
import { PastEntryTags } from './PastEntryText';
import { PenLine, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { formatEntryDateTime } from '../lib/dateFormat';
import { splitEntryContent } from '../lib/entryContent';
import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { get, set, del } from '../services/accountIdb';
import type { DiaryEntry, Language } from '../types';
import { SilkModal } from './silk/SilkModal';
import { SilkButton } from './silk/SilkButton';
import { generateSecureId } from '../services/idGenerator';
import { SecurityService } from '../services/securityService';
import { useBeforeVaultLock } from '../hooks/useVaultLock';

export function PastSupplements({
  entry,
  language,
  onAppend,
  onChangeAIVisibility,
  draftPassword,
  revealedId,
  hideTrigger = false,
  openRequest = 0,
}: {
  entry: DiaryEntry;
  language: Language;
  onAppend?: (
    entryId: string,
    content: string,
    supplementId: string,
    aiVisibility: 'private' | 'allowed',
  ) => Promise<void>;
  onChangeAIVisibility?: (entryId: string, aiVisibility: 'private' | 'allowed') => Promise<void>;
  draftPassword?: string | null;
  revealedId?: string;
  hideTrigger?: boolean;
  openRequest?: number;
}) {
  const [editor, setEditor] = useState<'supplement' | 'visibility' | null>(null);
  const [allowAI, setAllowAI] = useState(false);
  const currentlyAllowed = entry.aiVisibility === 'allowed';
  const appending = editor === 'supplement';
  const scopeId = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const [content, setContent] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [discarding, setDiscarding] = useState(false);
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    if (!appending || !restored) return;
    const timer = window.setTimeout(() => setRestored(false), 3000);
    return () => window.clearTimeout(timer);
  }, [appending, restored]);
  const [cleanupError, setCleanupError] = useState(false);
  const [showAll, setShowAll] = useState(false);
  useEffect(() => {
    if (revealedId) setShowAll(true);
  }, [revealedId]);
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
  const draftKey = `past-supplement-draft:${entry.id}`;
  useEffect(() => {
    let active = true;
    ++draftVersion.current;
    setDraftLoaded(false);
    draftDirty.current = false;
    setDraftBlocked(false);
    setContent('');
    submission.current = '';
    setRestored(false);
    void get<{ content: string; encrypted?: boolean; supplementId?: string }>(draftKey)
      .then(async (draft) => {
        if (!active) return;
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
            submission.current = draft.supplementId ?? '';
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
  }, [draftKey, draftPassword]);
  const zh = language === 'zh';
  const persistDraft = React.useCallback(
    async (text: string, version: number) => {
      const supplementId = submission.current;
      const write = draftWrites.current
        .catch(() => undefined)
        .then(async () => {
          if (version !== draftVersion.current) return;
          if (!text.trim()) {
            await del(draftKey);
          } else {
            const stored = draftPassword
              ? await SecurityService.encrypt(text, draftPassword)
              : text;
            if (version !== draftVersion.current) return;
            await set(draftKey, {
              content: stored,
              encrypted: Boolean(draftPassword),
              supplementId,
            });
          }
          if (version === draftVersion.current) draftDirty.current = false;
        });
      draftWrites.current = write;
      try {
        await write;
        return true;
      } catch {
        if (version === draftVersion.current)
          setError(
            zh
              ? '草稿保存失败，请保留此窗口并重试。'
              : 'Could not store the draft. Keep this window open and retry.',
          );
        return false;
      }
    },
    [draftKey, draftPassword, zh],
  );
  useEffect(() => {
    if (!draftLoaded || !draftDirty.current || busy) return;
    const version = ++draftVersion.current;
    const timer = window.setTimeout(() => void persistDraft(content, version), 350);
    return () => window.clearTimeout(timer);
  }, [content, draftLoaded, busy, persistDraft]);
  useLayoutEffect(() => {
    if (appending && draftLoaded) field.current?.focus({ preventScroll: true });
  }, [appending, draftLoaded]);
  useLayoutEffect(() => {
    if (!appending || !field.current || window.CSS?.supports?.('field-sizing', 'content')) return;
    const input = field.current;
    input.style.height = 'auto';
    input.style.height = input.scrollHeight + input.offsetHeight - input.clientHeight + 'px';
  }, [appending, content]);

  const openEditor = (mode: 'supplement' | 'visibility') => {
    if (pending.current) return;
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
    setEditor(null);
  };
  const discardDraft = async () => {
    if (pending.current || !draftLoaded) return;
    pending.current = true;
    setBusy(true);
    ++draftVersion.current;
    try {
      await draftWrites.current.catch(() => undefined);
      await del(draftKey);
      draftDirty.current = false;
      submission.current = '';
      setRestored(false);
      setContent('');
      setEditor(null);
    } catch {
      setError(zh ? '草稿未能清除，请重试。' : 'Could not discard the draft. Try again.');
    } finally {
      setBusy(false);
      pending.current = false;
    }
  };
  const hasContent = content.trim().length > 0;
  const visibilityChanged = Boolean(onChangeAIVisibility && allowAI !== currentlyAllowed);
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
  const canSave = appending
    ? Boolean((onAppend && draftLoaded && hasContent) || visibilityChanged)
    : visibilityChanged;
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (pending.current || discarding || !canSave) return;
    pending.current = true;
    setBusy(true);
    setError('');
    const choice = allowAI ? 'allowed' : 'private';
    try {
      if (appending && hasContent && onAppend) {
        await onAppend(entry.id, content, submission.current, choice);
        ++draftVersion.current;
        draftDirty.current = false;
        await draftWrites.current.catch(() => undefined);
        // The append has committed. A cleanup error must never trigger another append.
        try {
          await del(draftKey);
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
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : zh ? '保存失败，请重试' : 'Save failed. Retry.',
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
  useEffect(() => {
    if (openRequest > lastOpenRequest.current) {
      lastOpenRequest.current = openRequest;
      openEditorRef.current(onAppend ? 'supplement' : 'visibility');
    }
  }, [openRequest, onAppend]);
  return (
    <div className="past-supplements">
      {(showAll ? entry.supplements : entry.supplements?.slice(-3))?.map((item) => (
        <section key={item.id} data-supplement-id={item.id} className="past-supplement">
          <time dateTime={new Date(item.createdAt).toISOString()}>
            {zh ? '补充 · ' : 'Supplement · '}
            {formatEntryDateTime(item.createdAt, language)}
          </time>
          <p>{item.content}</p>
        </section>
      ))}
      {(entry.supplements?.length ?? 0) > 3 && (
        <button
          type="button"
          className="past-supplements__open"
          onClick={() => setShowAll((value) => !value)}
        >
          {showAll
            ? zh
              ? '收起补充'
              : 'Show less'
            : zh
              ? `查看全部 ${entry.supplements!.length} 条补充`
              : `Show all ${entry.supplements!.length} supplements`}
        </button>
      )}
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
              aria-label={currentlyAllowed ? (zh ? 'AI 可见' : 'Visible to AI') : undefined}
              title={currentlyAllowed ? (zh ? 'AI 可见' : 'Visible to AI') : undefined}
              disabled={busy}
              onClick={() => openEditor('visibility')}
            >
              {currentlyAllowed ? (
                <AIVisibleIcon />
              ) : (
                <>
                  <PrivateVisibilityIcon />
                  {zh ? '仅自己可见' : 'Only me'}
                </>
              )}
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
            <form onSubmit={save}>
              <div className="past-entry-editor__source">
                <time>{formatEntryDateTime(entry.createdAt, language)}</time>
                <p>{splitEntryContent(entry.content).body || (zh ? '素材记录' : 'Media entry')}</p>
                <PastEntryTags entry={entry} />
              </div>
              {appending && (
                <>
                  <div className="past-entry-editor__writing" data-empty={!content.trim()}>
                    <textarea
                      ref={field}
                      aria-label={zh ? '补充内容' : 'Supplement content'}
                      placeholder={zh ? '写下后来发生的事，或新的想法…' : 'What happened next?'}
                      value={content}
                      rows={2}
                      disabled={busy || !draftLoaded}
                      onChange={(event) => {
                        draftDirty.current = true;
                        setRestored(false);
                        setError('');
                        setDiscarding(false);
                        setContent(event.target.value);
                      }}
                    />
                    {draftLoaded && content.trim() && !discarding && (
                      <div className="past-entry-editor__draft">
                        {restored && (
                          <span role="status">{zh ? '已恢复草稿' : 'Draft restored'}</span>
                        )}
                        <button type="button" disabled={busy} onClick={() => setDiscarding(true)}>
                          {zh ? '放弃草稿' : 'Discard draft'}
                        </button>
                      </div>
                    )}
                  </div>
                  {draftBlocked && (
                    <p role="alert">
                      {zh
                        ? '暂时无法读取草稿，请解锁后重试。'
                        : 'Draft unavailable. Unlock and retry.'}
                    </p>
                  )}
                </>
              )}
              {discarding ? (
                <div className="past-entry-editor__discard">
                  <p>
                    {zh
                      ? '放弃这份文字草稿？原记录不会改变。'
                      : 'Discard this draft? Your entry will stay unchanged.'}
                  </p>
                  <div className="past-entry-editor__actions">
                    <SilkButton variant="ghost" disabled={busy} onClick={closeEditor}>
                      {zh ? '继续编辑' : 'Keep editing'}
                    </SilkButton>
                    <SilkButton variant="danger" disabled={busy} onClick={discardDraft}>
                      {zh ? '确认放弃' : 'Discard'}
                    </SilkButton>
                  </div>
                </div>
              ) : (
                <div className="past-entry-editor__decision" lang={zh ? 'zh' : 'en'}>
                  <label className="past-entry-editor__visibility-choice">
                    <input
                      type="checkbox"
                      checked={allowAI}
                      aria-describedby={scopeId}
                      disabled={busy}
                      onChange={(event) => setAllowAI(event.target.checked)}
                    />
                    {zh ? '允许 AI 可见' : 'Allow AI access'}
                  </label>
                  <span id={scopeId} hidden>
                    {allowAI || currentlyAllowed
                      ? zh
                        ? '适用于原文和全部补充。已发送的内容无法撤回。'
                        : 'Applies to the original and all supplements. Sent content cannot be recalled.'
                      : zh
                        ? '原文和全部补充仅自己可见。'
                        : 'Only you can see the original and all supplements.'}
                  </span>
                  <div className="past-entry-editor__actions">
                    <SilkButton
                      variant="ghost"
                      className={appending ? 'past-entry-editor__close' : undefined}
                      aria-label={appending ? (zh ? '关闭' : 'Close') : undefined}
                      data-cancel={appending ? undefined : true}
                      disabled={busy}
                      onClick={closeEditor}
                    >
                      {appending ? (
                        <>
                          <X aria-hidden="true" size={18} />
                          <span>{zh ? '关闭' : 'Close'}</span>
                        </>
                      ) : zh ? (
                        '取消'
                      ) : (
                        'Cancel'
                      )}
                    </SilkButton>
                    <SilkButton type="submit" disabled={busy || !canSave}>
                      {busy
                        ? zh
                          ? '保存中…'
                          : 'Saving…'
                        : allowAI
                          ? zh
                            ? '保存并允许 AI 可见'
                            : 'Save and allow AI'
                          : zh
                            ? '保存'
                            : 'Save'}
                    </SilkButton>
                  </div>
                </div>
              )}
              {error && <p role="alert">{error}</p>}
            </form>
          </SilkModal>,
          document.body,
        )}
    </div>
  );
}
