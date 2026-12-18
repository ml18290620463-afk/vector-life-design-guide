import { tagLabel } from '../constants/tags';
import { useAvatarLanguage } from '../../../hooks/useSharedLanguage';
import React, { useEffect, useId, useRef, useState } from 'react';
import { Anchor, ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { CONFIG } from '../constants/config';
import { useMaterialPicker } from '../hooks/useMaterialPicker';
import { getCanSend, getDisabledSendReason, isDraftEmpty } from '../state/nowRules';
import type { Material, NowDraft, NowRoute } from '../types/now';
import { MaterialLinkDialog, type MaterialLinkEdit } from './MaterialLinkDialog';
import { MaterialPreview } from './MaterialPreview';
import { NowMaterialPopover } from './NowMaterialPopover';
import { normalizeWebMaterialUrl } from '../../../lib/materialPersistence';
import { SilkFocusIsland } from '../../../components/silk/SilkFocusIsland';
import { SilkButton } from '../../../components/silk/SilkButton';
import { SilkModal } from '../../../components/silk/SilkModal';

interface NowPageProps {
  draft: NowDraft;
  setDraft: (updater: NowDraft | ((draft: NowDraft) => NowDraft)) => void;
  sending: boolean;
  onSend: () => void;
  onSaveDraft: () => Promise<boolean>;
  onDiscardDraft: () => Promise<boolean>;
  onExit: () => void;
  onRouteChange: (route: NowRoute) => void;
  showToast: (message: string) => void;
  mobileShell?: boolean;
}

export const NowPage: React.FC<NowPageProps> = ({
  draft,
  setDraft,
  sending,
  onSend,
  onSaveDraft,
  onDiscardDraft,
  onExit,
  onRouteChange,
  showToast,
  mobileShell = false,
}) => {
  const { t, language } = useAvatarLanguage();
  const [pastedUrl, setPastedUrl] = useState('');
  const [linkEditing, setLinkEditing] = useState<MaterialLinkEdit | null>(null);
  const [linkError, setLinkError] = useState('');
  const materialTrigger = useRef<HTMLButtonElement>(null);
  const [materialMenuOpen, setMaterialMenuOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [removedMaterial, setRemovedMaterial] = useState<{
    material: Material;
    index: number;
  } | null>(null);
  useEffect(() => {
    if (!removedMaterial) return;
    const timer = window.setTimeout(() => setRemovedMaterial(null), 5000);
    return () => window.clearTimeout(timer);
  }, [removedMaterial]);
  const [exitOpen, setExitOpen] = useState(false);
  const [exiting, setExiting] = useState(false);
  const exitInFlight = useRef(false);
  const finishExit = async (discard: boolean) => {
    if (exitInFlight.current || sending || picker.isReading()) return;
    exitInFlight.current = true;
    setExiting(true);
    try {
      if (!(await (discard ? onDiscardDraft() : onSaveDraft()))) {
        showToast(
          discard
            ? t('草稿未能清除，请重试', 'Could not clear the draft. Please retry.')
            : t(
                '草稿保存失败，请继续编辑并重试',
                'Could not save the draft. Keep editing and retry.',
              ),
        );
        return;
      }
      setExitOpen(false);
      if (discard) {
        picker.clearFailures();
        setPastedUrl('');
        setRemovedMaterial(null);
      } else onExit();
    } catch {
      showToast(
        discard
          ? t('草稿未能清除，请重试', 'Could not clear the draft. Please retry.')
          : t(
              '草稿保存失败，请继续编辑并重试',
              'Could not save the draft. Keep editing and retry.',
            ),
      );
    } finally {
      exitInFlight.current = false;
      setExiting(false);
    }
  };
  const picker = useMaterialPicker({
    materials: draft.materials,
    onAdd: (materials) => {
      setRemovedMaterial(null);
      setDraft((current) => ({ ...current, materials: [...current.materials, ...materials] }));
    },
    onError: (message) => {
      if (linkEditing !== null) setLinkError(t(message));
      else showToast(message);
    },
  });
  const canSend = getCanSend(draft) && !picker.failures.length;
  const accessNoteId = useId();
  const showAccessNote = draft.aiVisibility === 'allowed' && !picker.reading;
  const tagSummary = [...draft.event_tags, ...draft.mood_tags]
    .map((tag) => tagLabel(tag, language))
    .join(' · ');

  const handleImageImport = () => {
    setMaterialMenuOpen(false);
    materialTrigger.current?.focus({ preventScroll: true });
    picker.openImagePicker();
  };

  const handleVideoImport = () => {
    setMaterialMenuOpen(false);
    materialTrigger.current?.focus({ preventScroll: true });
    picker.openVideoPicker();
  };

  const handleLinkImport = () => {
    setMaterialMenuOpen(false);
    setLinkError('');
    setLinkEditing({ url: '', opener: materialTrigger.current });
  };

  const handleBack = () => {
    if (sending || exitInFlight.current || picker.isReading()) return;
    if (picker.hasFailures()) {
      showToast(t('请重试或移除未读取的素材', 'Retry or remove the unread attachments.'));
      return;
    }
    if (isDraftEmpty(draft)) {
      onExit();
      return;
    }
    void finishExit(false);
  };

  const handleSendClick = () => {
    if (picker.isReading() || sending || exiting) return;
    if (picker.hasFailures()) {
      showToast(t('请重试或移除未读取的素材', 'Retry or remove the unread attachments.'));
      return;
    }
    const reason = getDisabledSendReason(draft);
    if (reason) {
      showToast(t(reason));
      return;
    }
    setRemovedMaterial(null);
    onSend();
  };

  const removeMaterial = (id: string) => {
    if (sending || exitInFlight.current || picker.isReading()) return;
    const index = draft.materials.findIndex((material) => material.id === id);
    if (index < 0) return;
    setRemovedMaterial({ material: draft.materials[index], index });
    setDraft((current) => ({
      ...current,
      materials: current.materials
        .filter((material) => material.id !== id)
        .map((material, index) => ({ ...material, sort_order: index })),
    }));
  };
  const moveMaterial = (id: string, offset: number) => {
    setDraft((current) => {
      const materials = [...current.materials];
      const from = materials.findIndex((item) => item.id === id);
      const to = from + offset;
      if (from < 0 || to < 0 || to >= materials.length) return current;
      [materials[from], materials[to]] = [materials[to], materials[from]];
      return {
        ...current,
        materials: materials.map((item, index) => ({ ...item, sort_order: index })),
      };
    });
  };
  const updateMaterialDescription = (id: string, description: string) => {
    if (sending || exitInFlight.current || picker.isReading()) return;
    setDraft((current) => ({
      ...current,
      materials: current.materials.map((material) =>
        material.id === id ? { ...material, description } : material,
      ),
    }));
  };
  const replaceMaterialLink = (id: string, trigger: HTMLButtonElement) => {
    if (sending || exitInFlight.current || picker.isReading()) return;
    const material = draft.materials.find((candidate) => candidate.id === id);
    if (!material) return;
    setLinkError('');
    setLinkEditing({ id, url: material.url, opener: trigger });
  };
  const submitLink = (url: string) => {
    if (!linkEditing || sending || exiting || picker.isReading()) return;
    if (!linkEditing.id) {
      if (!picker.addLink(url)) return;
    } else {
      setDraft((current) => ({
        ...current,
        materials: current.materials.map((candidate) =>
          candidate.id === linkEditing.id
            ? { ...candidate, url, meta: { ...candidate.meta, title: url } }
            : candidate,
        ),
      }));
    }
    setLinkEditing(null);
  };

  return (
    // File drop and paste complement the keyboard-accessible file picker.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <main
      className={`now-page ${dragging ? 'now-page--dragging' : ''}`}
      data-testid="now-page"
      onPaste={(event) => {
        if (linkEditing !== null) return;
        if (!event.clipboardData.files.length) {
          const text = event.clipboardData.getData('text/plain').trim();
          if (/^(https?:\/\/|www\.)\S+$/i.test(text) && normalizeWebMaterialUrl(text))
            setPastedUrl(text);
          return;
        }
        if (sending || exiting || picker.isReading()) {
          event.preventDefault();
          return;
        }
        void picker.addFiles(event.clipboardData.files);
        if (!event.clipboardData.getData('text/plain')) event.preventDefault();
      }}
      onDragOver={(event) => {
        if (Array.from(event.dataTransfer.types).includes('Files')) {
          event.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(event) => {
        setDragging(false);
        if (!event.dataTransfer.files.length) return;
        event.preventDefault();
        if (!sending && !exiting && !picker.isReading())
          void picker.addFiles(event.dataTransfer.files);
      }}
    >
      {linkEditing && (
        <MaterialLinkDialog
          edit={linkEditing}
          disabled={sending || exiting || picker.reading}
          linkError={linkError}
          onError={setLinkError}
          onSubmit={submitLink}
          onClose={() => setLinkEditing(null)}
        />
      )}
      <header className="now-header">
        <button
          type="button"
          className="now-icon-button"
          onClick={handleBack}
          disabled={sending || exiting || picker.reading}
          aria-label={mobileShell ? t('返回过去', 'Back to Past') : t('返回', 'Back')}
        >
          <ArrowLeft size={20} />
        </button>
        <time className="now-time" dateTime={draft.record_time}>
          {draft.display_time}
        </time>
        {isDraftEmpty(draft) ? (
          <span className="now-header__spacer" aria-hidden="true" />
        ) : (
          <button
            type="button"
            className="now-tool-button"
            aria-label={t('清空草稿', 'Clear draft')}
            disabled={sending || exiting || picker.reading}
            onClick={() => setExitOpen(true)}
          >
            <Trash2 size={16} aria-hidden="true" />
          </button>
        )}
      </header>

      <div className={`now-card${isDraftEmpty(draft) ? ' now-card--empty' : ''}`}>
        <section className="now-editor">
          <SilkFocusIsland className="now-editor__surface">
            <label htmlFor="now-record-text" className="sr-only">
              {t('此刻发生了什么？', 'What is happening now?')}
            </label>
            <textarea
              id="now-record-text"
              value={draft.text}
              maxLength={CONFIG.MAX_TEXT_LENGTH}
              disabled={sending || exiting}
              onChange={(event) =>
                setDraft((current) => ({ ...current, text: event.target.value }))
              }
              onKeyDown={(event) => {
                if (
                  event.key === 'Enter' &&
                  (event.metaKey || event.ctrlKey) &&
                  !event.nativeEvent.isComposing &&
                  event.keyCode !== 229
                ) {
                  event.preventDefault();
                  handleSendClick();
                }
              }}
              placeholder={t('写下此刻', 'Write about this moment')}
              aria-describedby={
                draft.text.length >= CONFIG.MAX_TEXT_LENGTH * 0.9 ? 'now-record-count' : undefined
              }
            />
            {draft.text.length >= CONFIG.MAX_TEXT_LENGTH * 0.9 && (
              <div className="now-editor__meta">
                <span id="now-record-count" aria-live="polite">
                  {draft.text.length}/{CONFIG.MAX_TEXT_LENGTH}
                </span>
              </div>
            )}
          </SilkFocusIsland>
        </section>

        {pastedUrl && (
          <div className="now-pasted-link">
            <button
              type="button"
              disabled={sending || exiting || picker.reading}
              onClick={() => {
                if (picker.addLink(pastedUrl)) setPastedUrl('');
              }}
            >
              {t('添加为链接', 'Add as link')}
            </button>
            <button
              type="button"
              aria-label={t('忽略链接建议', 'Dismiss link suggestion')}
              onClick={() => setPastedUrl('')}
            >
              {t('关闭', 'Close')}
            </button>
          </div>
        )}
        {picker.failures.map((item) => (
          <div key={item.id} className="now-material-failure" role="alert">
            <span>
              {item.file.name} · {t(item.message)}
            </span>
            <button
              type="button"
              disabled={picker.reading}
              onClick={
                item.reselectVideo ? handleVideoImport : () => void picker.retryFailure(item.id)
              }
            >
              {item.reselectVideo ? t('重新选择', 'Choose another') : t('重试', 'Retry')}
            </button>
            <button
              type="button"
              disabled={picker.reading}
              onClick={() => picker.removeFailure(item.id)}
            >
              {t('移除', 'Remove')}
            </button>
          </div>
        ))}
        {(draft.materials.length > 0 || removedMaterial || picker.isUploading) && (
          <div className="now-materials-row">
            {(draft.materials.length > 0 || picker.isUploading) && (
              <MaterialPreview
                materials={draft.materials}
                pendingUploads={picker.pendingUploads}
                onAddImage={handleImageImport}
                onRemove={removeMaterial}
                onMove={moveMaterial}
                onUpdateDescription={updateMaterialDescription}
                onReplaceLink={replaceMaterialLink}
              />
            )}
            {removedMaterial && (
              <button
                type="button"
                className="now-undo-material"
                onClick={() => {
                  const { material, index } = removedMaterial;
                  setDraft((current) => {
                    if (current.materials.some((item) => item.id === material.id)) return current;
                    const next = [...current.materials];
                    next.splice(Math.min(index, next.length), 0, material);
                    return {
                      ...current,
                      materials: next.map((item, position) => ({ ...item, sort_order: position })),
                    };
                  });
                  setRemovedMaterial(null);
                }}
              >
                {t('撤销删除素材', 'Undo attachment removal')}
              </button>
            )}
          </div>
        )}

        <div className="now-actions">
          <div className="now-tool-row">
            <button
              type="button"
              className="now-anchor-point"
              onClick={() => onRouteChange('tags')}
              disabled={sending || exiting || picker.reading}
              aria-label={t('心情与事件', 'Mood and events')}
            >
              <span className="now-anchor-point__icon" aria-hidden="true">
                <Anchor size={20} />
              </span>
              <span className="now-anchor-point__meta">
                <span className="now-anchor-point__summary" title={tagSummary || undefined}>
                  {tagSummary || t('标签', 'Tags')}
                </span>
              </span>
            </button>
            <button
              type="button"
              ref={materialTrigger}
              className={`now-tool-button now-tool-button--add ${materialMenuOpen ? 'is-open' : ''}`}
              disabled={sending || exiting || picker.reading}
              aria-label={
                materialMenuOpen
                  ? t('收起素材', 'Hide attachments')
                  : t('添加素材', 'Add attachment')
              }
              aria-expanded={materialMenuOpen}
              onClick={() => setMaterialMenuOpen((open) => !open)}
            >
              <Plus size={21} />
            </button>
            <label className="now-visibility-choice">
              <input
                type="checkbox"
                checked={draft.aiVisibility === 'allowed'}
                aria-describedby={showAccessNote ? accessNoteId : undefined}
                disabled={sending || exiting}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    aiVisibility: event.target.checked ? 'allowed' : 'private',
                  }))
                }
              />
              {t('允许 AI 可见', 'Allow AI access')}
            </label>
          </div>
          {materialMenuOpen ? (
            <NowMaterialPopover
              disabled={sending || exiting || picker.reading}
              materials={draft.materials}
              onImage={handleImageImport}
              onVideo={handleVideoImport}
              onLink={handleLinkImport}
            />
          ) : null}
        </div>

        <footer className="now-bottom-bar">
          {showAccessNote && (
            <span className="now-visibility-note" id={accessNoteId} role="status">
              <span>{t('保存后分身可参考本条。', 'AI can use this entry once saved.')}</span>{' '}
              <span>{t('已发送内容无法撤回。', 'Sent content cannot be recalled.')}</span>
            </span>
          )}
          {picker.reading && (
            <span className="now-upload-status">{t('素材处理中…', 'Processing attachments…')}</span>
          )}
          <SilkButton
            type="button"
            variant="primary"
            className="now-send-button"
            data-state={sending ? 'loading' : canSend ? 'enabled' : 'disabled'}
            onClick={handleSendClick}
            aria-label={t('保存到过去', 'Save to Past')}
            aria-busy={sending || picker.reading}
            disabled={sending || exiting || picker.reading || picker.failures.length > 0}
          >
            <span>
              {picker.reading
                ? t('素材处理中…', 'Processing attachments…')
                : sending
                  ? t('保存中…', 'Saving…')
                  : t('保存', 'Save')}
            </span>
          </SilkButton>
        </footer>
      </div>
      <SilkModal
        dismissOnBackdrop
        handleSystemClose
        open={exitOpen}
        title={t('清空草稿？', 'Clear draft?')}
        onClose={() => {
          if (!exiting) setExitOpen(false);
        }}
        className="now-exit-dialog"
      >
        <div className="now-exit-dialog__actions">
          <SilkButton
            variant="secondary"
            disabled={exiting}
            type="button"
            onClick={() => setExitOpen(false)}
          >
            {t('继续编辑', 'Keep editing')}
          </SilkButton>
          <SilkButton variant="danger" disabled={exiting} onClick={() => void finishExit(true)}>
            {t('确认清空', 'Confirm clear')}
          </SilkButton>
        </div>
      </SilkModal>
      <input
        ref={picker.imageInputRef}
        hidden
        type="file"
        accept="image/*"
        multiple
        onChange={(event) => {
          void picker.addFiles(event.target.files, 'image');
          event.target.value = '';
        }}
      />
      <input
        ref={picker.videoInputRef}
        hidden
        type="file"
        accept="video/*"
        onChange={(event) => {
          void picker.addFiles(event.target.files, 'video');
          event.target.value = '';
        }}
      />
    </main>
  );
};
