import { SilkButton } from '../../../components/silk/SilkButton';
import { useAvatarLanguage } from '../../../hooks/useSharedLanguage';
import { AIVisibleIcon, PrivateVisibilityIcon } from '../../../components/PrivateVisibilityIcon';
import { resolveOntologyEvidence } from '../../../services/avatarSourceEvidence';
import { readAvatarConfirmationPreview } from '../../../services/avatarOntologyStore';
import { subscribeVault } from '../../../services/vaultTransaction';
import type { AvatarSession, EvidencedByEdge } from '../types';
import type { DiaryEntry } from '../../../types';
import { selfMemoryVoice } from '../../../services/avatarMemoryVoice';
import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { CognitiveObject } from '../types';

const EMPTY_ENTRIES: DiaryEntry[] = [];

export function AvatarMemoryDetail({
  memory,
  previousStatement = null,
  entries = EMPTY_ENTRIES,
  onSelectEntry,
  onClose,
  onSave,
  onSupersede,
  onToggleGuardrail,
  readOnly = false,
  busy = false,
}: {
  memory: CognitiveObject;
  previousStatement?: string | null;
  sources?: CognitiveObject[];
  entries?: DiaryEntry[];
  onSelectEntry?: (entryId: string) => void;
  onClose: () => void;
  busy?: boolean;
  onSave: (
    statement: string,
    status: 'confirmed' | 'rejected',
    aiVisible?: boolean,
  ) => void;
  onSupersede: (statement: string) => void;
  onToggleGuardrail?: (enabled: boolean) => void;
  /** Canonical past/future records are indexed here and edited in their owner module. */
  readOnly?: boolean;
}) {
  const { language, t } = useAvatarLanguage();
  const [sourceState, setSourceState] = useState<{
    memory: CognitiveObject;
    inputEntries: DiaryEntry[];
    entries: DiaryEntry[];
    token: string;
    sessions: AvatarSession[];
    evidence: EvidencedByEdge[];
  } | null>(null);
  useEffect(() => {
    let active = true;
    let generation = 0;
    const reload = () => {
      const request = ++generation;
      setSourceState(null);
      void readAvatarConfirmationPreview().then(
        ({ privacyToken, graph, entries: storedEntries }) => {
          if (active && request === generation)
            setSourceState({
              memory,
              inputEntries: entries,
              entries: storedEntries,
              token: privacyToken,
              sessions: graph.sessions ?? [],
              evidence: graph.edges.filter(
                (edge): edge is EvidencedByEdge =>
                  edge.type === 'EVIDENCED_BY' && edge.fromId === memory.id,
              ),
            });
        },
        () => {
          if (active && request === generation) setSourceState(null);
        },
      );
    };
    const unsubscribe = subscribeVault(reload);
    reload();
    return () => {
      active = false;
      unsubscribe();
    };
  }, [memory, entries]);
  // Props can invalidate a preview but cannot authorize or supply original evidence.
  const sourcesReady = sourceState?.memory === memory && sourceState?.inputEntries === entries;
  const evidence = sourcesReady
    ? resolveOntologyEvidence(
        sourceState.evidence,
        sourceState.entries,
        sourceState.sessions,
        Date.now(),
        sourceState.token,
      )
    : [];
  const dialog = useRef<HTMLDialogElement>(null);
  const pending = memory.status === 'candidate';
  const isPatternObservation = memory.domain === 'my_understanding' && pending;
  const isConfirmedPattern = memory.domain === 'my_understanding' && !pending;
  const timeSensitive = memory.validity.mode === 'staged';
  const updatedAt = memory.updatedAt;
  const retainedWithoutExperience = memory.status === 'retained_after_source_delete';
  const updateLabel = timeSensitive ? t('确认更新') : t('保存修改');
  const [editing, setEditing] = useState(pending);
  const [forgetting, setForgetting] = useState(false);
  const [text, setText] = useState(memory.statement);
  const [allowAI, setAllowAI] = useState(pending ? false : memory.privacy.aiVisible);
  const [discarding, setDiscarding] = useState(false);
  const dirty = editing && text !== memory.statement;
  const requestClose = () => {
    if (busy) return;
    if (forgetting) setForgetting(false);
    else if (discarding) setDiscarding(false);
    else if (dirty) setDiscarding(true);
    else onClose();
  };
  useEffect(() => {
    const previous = document.activeElement;
    const element = dialog.current;
    element?.showModal();
    return () => {
      element?.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className="avatar-memory-dialog"
      aria-labelledby="avatar-memory-detail-title"
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
    >
      <header className="avatar-memory-dialog__header">
        <button
          type="button"
          className="avatar-memory-dialog__back"
          aria-label={t('返回分身')}
          onClick={requestClose}
        >
          <ArrowLeft aria-hidden="true" />
        </button>
        <h2 id="avatar-memory-detail-title">
          {forgetting
            ? t('暂不采用这条理解？')
            : isPatternObservation
              ? t('确认这条模式？')
              : pending
                ? t('确认记忆')
                : t('记忆详情')}
        </h2>
      </header>
      {forgetting ? (
        <p>{t('分身将不再使用这条理解，原始记录和经历不会删除。')}</p>
      ) : editing ? (
        <>
          {pending && memory.pendingRevision && (
            <div className="avatar-memory-detail__revision-compare">
              <strong>{t('此前看法', 'Before')}</strong>
              <p>{previousStatement ?? t('原有认识', 'Previous view')}</p>
              <small>{memory.pendingRevision.reason}</small>
            </div>
          )}
          <label htmlFor="avatar-memory-edit">{t('记忆内容')}</label>
          {isConfirmedPattern && (
            <p className="avatar-memory-detail__guidance">
              {t('只有当这个规律持续变化时再修订；一次情绪或事件更适合留在记录中。')}
            </p>
          )}
          <textarea
            id="avatar-memory-edit"
            rows={3}
            disabled={busy || discarding}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          {pending && (
            <label className="avatar-inbox-proposals__visibility">
              <input
                type="checkbox"
                checked={allowAI}
                disabled={busy || discarding}
                onChange={(event) => setAllowAI(event.target.checked)}
              />
              <span>{t('允许 AI 可见', 'Allow AI access')}</span>
            </label>
          )}
        </>
      ) : (
        <>
          <p className="avatar-memory-detail__privacy">
            {memory.privacy.aiVisible ? (
              <AIVisibleIcon label={t('AI 可见', 'Visible to AI')} />
            ) : (
              <>
                <PrivateVisibilityIcon />
                {t('仅自己可见')}
              </>
            )}
          </p>
          <p className="avatar-memory-detail__statement">{selfMemoryVoice(memory.statement)}</p>
        </>
      )}
      {!forgetting && !pending && (
        <p className="avatar-memory-detail__status">
          {timeSensitive ? t('当前状态 · ') : t('已确认 · ')}
          {t('最近更新于', 'Updated')}{' '}
          {new Date(updatedAt).toLocaleDateString(language === 'en' ? 'en-US' : 'zh-CN')}
        </p>
      )}
      {!editing &&
        !forgetting &&
        !pending &&
        memory.status === 'confirmed' &&
        memory.guardrail &&
        onToggleGuardrail && (
          <label className="avatar-memory-detail__guardrail">
            <input
              type="checkbox"
              checked={memory.guardrail.enabled}
              disabled={busy}
              onChange={(event) => onToggleGuardrail(event.target.checked)}
            />
            {t(
              '在选择与复盘时提醒我对照这条原则',
              'Remind me of this principle when deciding or reviewing',
            )}
          </label>
        )}
      {!forgetting && retainedWithoutExperience && (
        <p className="avatar-memory-detail__retained">
          {t('这条理解由你选择保留；原始经历已删除，因此不再显示经历依据。')}
        </p>
      )}
      {!forgetting && evidence.length > 0 && (
        <details className="avatar-memory-dialog__context">
          <summary>{t('出处摘录')}</summary>
          {evidence.map((source, index) => (
            <blockquote key={`${source.id}:${index}`}>
              <p>{source.verbatimQuote}</p>
              <small>
                {source.sourceKind === 'now_entry' || source.sourceKind === 'past_experience'
                  ? t('过往记录')
                  : source.sourceKind === 'chat_user_message'
                    ? t('来自聊天自述')
                    : t('来自记录')}
              </small>
              {(source.sourceKind === 'now_entry' || source.sourceKind === 'past_experience') &&
                onSelectEntry &&
                !dirty && (
                  <button type="button" onClick={() => onSelectEntry(source.toId)}>
                    {t('查看原始记录', 'View original record')}
                  </button>
                )}
            </blockquote>
          ))}
        </details>
      )}
      {discarding && (
        <p role="status">
          {t(
            '放弃本次修改？原有记忆不会改变。',
            'Discard these changes? Your original memory will remain unchanged.',
          )}
        </p>
      )}
      <div className="avatar-memory-dialog__actions">
        {discarding ? (
          <>
            <button
              type="button"
              onClick={() => {
                setDiscarding(false);
                requestAnimationFrame(() => dialog.current?.querySelector('textarea')?.focus());
              }}
            >
              {t('继续编辑', 'Keep editing')}
            </button>
            <button type="button" className="avatar-memory-discard" onClick={onClose}>
              {t('放弃修改', 'Discard changes')}
            </button>
          </>
        ) : forgetting ? (
          <>
            <button disabled={busy} type="button" onClick={() => setForgetting(false)}>
              {t('取消')}
            </button>
            <button
              disabled={busy}
              type="button"
              onClick={() => onSave(memory.statement, 'rejected')}
            >
              {t('暂不采用')}
            </button>
          </>
        ) : (
          <>
            <button disabled={busy} type="button" onClick={requestClose}>
              {t('关闭')}
            </button>
            {editing ? (
              <>
                {pending && !dirty && (
                  <button
                    disabled={busy}
                    type="button"
                    onClick={() => onSave(memory.statement, 'rejected')}
                  >
                    {memory.pendingRevision ? t('保留原说法', 'Keep original') : t('暂不采用')}
                  </button>
                )}
                <SilkButton
                  type="button"
                  disabled={busy || !text.trim()}
                  onClick={() => (pending ? onSave(text, 'confirmed', allowAI) : onSupersede(text))}
                >
                  {pending
                    ? memory.pendingRevision
                      ? t('确认更新', 'Confirm update')
                      : t('确认记住')
                    : updateLabel}
                </SilkButton>
              </>
            ) : (
              <>
                {!readOnly && (
                  <>
                    <button disabled={busy} type="button" onClick={() => setEditing(true)}>
                      {timeSensitive ? t('已经变化') : t('调整表述')}
                    </button>
                    <button disabled={busy} type="button" onClick={() => setForgetting(true)}>
                      {t('暂不采用')}
                    </button>
                  </>
                )}
              </>
            )}
          </>
        )}
      </div>
    </dialog>
  );
}
