import { reviewExpired } from '../../../services/avatarReviewExpiry';
import { ArrowLeft } from 'lucide-react';
import React, { useState } from 'react';
import type { AvatarOntologySnapshot } from '../../../services/avatarOntologyStore';
import type { AvatarReviewProposal } from '../../../services/avatarReviewInbox';
import { selfMemoryVoice } from '../../../services/avatarMemoryVoice';
import { saveArchiveDirection } from '../../../services/futureRepository';

export function AvatarInboxProposals({
  graph,
  proposals,
  reviewCount,
  onClose,
  saving,
  t,
  setSaving,
  showToast,
  onRejectProposal,
  onConfirmProposal,
}: {
  graph: AvatarOntologySnapshot;
  proposals: AvatarReviewProposal[];
  reviewCount?: number;
  onClose: () => void;
  saving: boolean;
  t: (zh: string, en?: string) => string;
  setSaving: (busy: boolean) => void;
  showToast: (message: string) => void;
  onRejectProposal?: (proposalId: string) => Promise<void>;
  onConfirmProposal?: (
    proposalId: string,
    aiVisible: boolean,
    confirmedRevision?: { previousObjectId: string; reason: string },
  ) => Promise<{ becameConfirmed: boolean }>;
}) {
  const dialog = React.useRef<HTMLDialogElement>(null);
  React.useEffect(() => {
    const el = dialog.current;
    const previous = document.activeElement;
    el?.showModal();
    return () => {
      el?.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, []);
  const [sendingFutureId, setSendingFutureId] = useState<string | null>(null);
  const [futureKind, setFutureKind] = useState<'vision' | 'goal' | 'action'>('action');

  if (!proposals.length) return null;

  const handleReject = async (proposal: AvatarReviewProposal) => {
    if (!onRejectProposal || saving) return;
    setSaving(true);
    try {
      await onRejectProposal(proposal.id);
      if (sendingFutureId === proposal.id) setSendingFutureId(null);
      showToast(proposal.action === 'propose_supersede' ? t('已保留原说法') : t('已忽略'));
    } catch {
      showToast(t('保存失败，请重试', 'Save failed. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirm = async (proposal: AvatarReviewProposal) => {
    if (!onConfirmProposal || saving) return;
    setSaving(true);
    try {
      const rev =
        proposal.action === 'propose_supersede' &&
        proposal.targetObjectId &&
        proposal.revisionReason
          ? { previousObjectId: proposal.targetObjectId, reason: proposal.revisionReason }
          : undefined;
      const aiAllowed = true;
      const result = await onConfirmProposal(proposal.id, aiAllowed, rev);
      showToast(
        result.becameConfirmed
          ? t('已记下', 'Saved')
          : t('已留作线索，待更多经历印证', 'Kept as a tentative observation'),
      );
    } catch {
      showToast(t('保存失败，请重试', 'Save failed. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  const handleSendToFuture = async (proposal: AvatarReviewProposal) => {
    if (saving || reviewExpired(proposal)) return;
    setSaving(true);
    try {
      await saveArchiveDirection({
        proposalId: proposal.id,
        aiVisibility: 'private',
        kind: futureKind,
        text: proposal.statement,
        tags: [],
        sourceRefs: proposal.evidenceAnchors.map((anchor) => ({
          source: 'message' as const,
          id: anchor.sourceId,
          excerpt: anchor.verbatimQuote,
          createdAt: Date.parse(anchor.sourceOccurredAt),
          sessionId: proposal.sessionId,
        })),
      });
      if (onRejectProposal) await onRejectProposal(proposal.id);
      setSendingFutureId(null);
      showToast(
        futureKind === 'action'
          ? t('已存入推进', 'Added to Progress')
          : t('已存入定向', 'Added to Directions'),
      );
    } catch {
      showToast(t('保存失败，请重试', 'Save failed. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={dialog}
      className="avatar-memory-dialog avatar-review-dialog"
      aria-labelledby="avatar-review-heading"
      onCancel={(event) => {
        event.preventDefault();
        if (!saving) onClose();
      }}
    >
      <header className="avatar-memory-dialog__header">
        <button
          className="avatar-memory-dialog__back"
          type="button"
          aria-label={t('稍后处理', 'Review later')}
          disabled={saving}
          onClick={onClose}
        >
          <ArrowLeft size={18} />
        </button>
        <h2 id="avatar-review-heading">
          {t('确认记忆')}
          {(reviewCount ?? proposals.length) > 1 ? ' · ' + (reviewCount ?? proposals.length) : ''}
        </h2>
      </header>
      <section className="avatar-inbox-proposals" aria-label={t('待确认整理建议')}>
        {proposals.slice(0, 1).map((proposal) => {
          const isRevision =
            proposal.action === 'propose_supersede' && Boolean(proposal.targetObjectId);
          const isActionGoal = proposal.kind === 'goal';
          const priorObj = isRevision
            ? graph.objects.find(
                (item) => item.privacy.aiVisible && item.id === proposal.targetObjectId,
              )
            : undefined;

          return (
            <article
              className={`avatar-library__candidate ${isRevision ? 'avatar-library__candidate--cautious' : ''}`}
              key={proposal.id}
            >
              {isRevision ? (
                <div className="avatar-library__revision-pair">
                  <div>
                    <strong>{t('此前看法', 'Before')}</strong>
                    <p>{priorObj ? selfMemoryVoice(priorObj.statement) : t('原有认识')}</p>
                  </div>
                  <div>
                    <strong>{t('最新认识', 'Now')}</strong>
                    <p>{selfMemoryVoice(proposal.statement)}</p>
                  </div>
                  {proposal.revisionReason && <small>{proposal.revisionReason}</small>}
                </div>
              ) : (
                <p className="avatar-library__candidate-statement">
                  {selfMemoryVoice(proposal.statement)}
                </p>
              )}
              {proposal.evidenceAnchors[0]?.verbatimQuote && (
                <details className="avatar-inbox-proposals__quote">
                  <summary>{t('出处摘录')}</summary>
                  <blockquote>{proposal.evidenceAnchors[0].verbatimQuote}</blockquote>
                </details>
              )}
              <p className="avatar-memory-dialog__hint">
                {t(
                  '生成后 24 小时内未确认，自动取消。',
                  'Unconfirmed suggestions expire 24 hours after creation.',
                )}
              </p>
              {isActionGoal && sendingFutureId === proposal.id ? (
                <div className="avatar-inbox-proposals__future-picker">
                  <label>
                    {t('送到未来为', 'Save in Future as')}
                    <select
                      value={futureKind}
                      onChange={(event) =>
                        setFutureKind(event.target.value as 'vision' | 'goal' | 'action')
                      }
                    >
                      <option value="action">{t('推进', 'Progress')}</option>
                      <option value="goal">{t('定向', 'Direction')}</option>
                    </select>
                  </label>
                  <div className="avatar-library__candidate-actions">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setSendingFutureId(null)}
                    >
                      {t('取消', 'Cancel')}
                    </button>
                    <button
                      type="button"
                      className="avatar-library__candidate-confirm"
                      disabled={saving}
                      onClick={() => void handleSendToFuture(proposal)}
                    >
                      {t('确认送到未来', 'Confirm send to Future')}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="avatar-library__candidate-actions">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleReject(proposal)}
                  >
                    {isRevision ? t('保留原说法', 'Keep original') : t('不用', 'Dismiss')}
                  </button>
                  {isActionGoal ? (
                    <button
                      type="button"
                      className="avatar-library__candidate-confirm"
                      disabled={saving}
                      onClick={() => setSendingFutureId(proposal.id)}
                    >
                      {t('送到未来 ›', 'Send to Future ›')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="avatar-library__candidate-confirm"
                      disabled={saving}
                      onClick={() => void handleConfirm(proposal)}
                    >
                      {isRevision
                        ? t('确认更新', 'Confirm update')
                        : t('让分身记住', 'Remember this')}
                    </button>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </section>
    </dialog>
  );
}
