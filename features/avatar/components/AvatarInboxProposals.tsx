import React, { useState } from 'react';
import type { AvatarOntologySnapshot } from '../../../services/avatarOntologyStore';
import type { AvatarReviewProposal } from '../../../services/avatarReviewInbox';
import { selfMemoryVoice } from '../../../services/avatarMemoryVoice';
import { saveArchiveDirection } from '../../../services/futureRepository';

export function AvatarInboxProposals({
  graph,
  proposals,
  saving,
  t,
  setSaving,
  showToast,
  onRejectProposal,
  onConfirmProposal,
}: {
  graph: AvatarOntologySnapshot;
  proposals: AvatarReviewProposal[];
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
  const [aiVisibleById, setAiVisibleById] = useState<Record<string, boolean>>({});
  const [sendingFutureId, setSendingFutureId] = useState<string | null>(null);
  const [futureKind, setFutureKind] = useState<'vision' | 'goal' | 'action'>('action');

  if (!proposals.length) return null;

  const isVisible = (id: string) => Boolean(aiVisibleById[id]);

  const handleReject = async (proposal: AvatarReviewProposal) => {
    if (!onRejectProposal || saving) return;
    setSaving(true);
    try {
      await onRejectProposal(proposal.id);
      if (sendingFutureId === proposal.id) setSendingFutureId(null);
      showToast(proposal.action === 'propose_supersede' ? t('已保留原说法') : t('已忽略'));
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
      const aiAllowed = isVisible(proposal.id);
      const result = await onConfirmProposal(proposal.id, aiAllowed, rev);
      showToast(
        result.becameConfirmed
          ? aiAllowed
            ? t('已记下 · 允许分身引用', 'Saved · Avatar can reference')
            : t('已记下 · 仅自己可见', 'Saved · Private')
          : t('已保留为观察线索，更多独立证据支持后再请你确认'),
      );
    } catch {
      showToast(t('保存失败，请重试', 'Save failed. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  const handleSendToFuture = async (proposal: AvatarReviewProposal) => {
    if (saving) return;
    setSaving(true);
    try {
      await saveArchiveDirection({
        proposalId: proposal.id,
        aiVisibility: isVisible(proposal.id) ? 'allowed' : 'private',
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
      showToast(t('已送到未来', 'Sent to Future'));
    } catch {
      showToast(t('保存失败，请重试', 'Save failed. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="avatar-inbox-proposals" aria-label={t('待确认整理建议')}>
      <small className="avatar-inbox-proposals__hint">
        {t(
          '待确认建议仅保存在本机加密库，确认后随记忆一起备份。',
          'Pending suggestions are stored encrypted on this device and backed up once confirmed.',
        )}
      </small>
      {proposals.map((proposal) => {
        const isRevision =
          proposal.action === 'propose_supersede' && Boolean(proposal.targetObjectId);
        const isActionGoal = proposal.kind === 'goal';
        const priorObj = isRevision
          ? graph.objects.find((item) => item.id === proposal.targetObjectId)
          : undefined;
        const allowed = isVisible(proposal.id);
        return (
          <article
            className={`avatar-library__candidate ${isRevision ? 'avatar-library__candidate--cautious' : ''}`}
            key={proposal.id}
          >
            <small className="avatar-library__candidate-status">
              {isRevision
                ? t('修订待确认', 'Revision pending review')
                : isActionGoal
                  ? t('行动与目标建议', 'Action or goal suggestion')
                  : t('待确认')}
            </small>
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
              <small className="avatar-inbox-proposals__quote">
                {t('来自你的原话：', 'From your words: ')}“{proposal.evidenceAnchors[0].verbatimQuote}”
              </small>
            )}
            <label className="avatar-inbox-proposals__visibility">
              <input
                type="checkbox"
                checked={allowed}
                disabled={saving}
                onChange={(event) =>
                  setAiVisibleById((prev) => ({
                    ...prev,
                    [proposal.id]: event.target.checked,
                  }))
                }
              />
              <span>{t('允许 AI 可见', 'Allow AI access')}</span>
            </label>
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
                    <option value="action">{t('下一步行动', 'Next action')}</option>
                    <option value="goal">{t('定向目标', 'Direction goal')}</option>
                    <option value="vision">{t('长期愿景', 'Long-term vision')}</option>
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
                <button type="button" disabled={saving} onClick={() => void handleReject(proposal)}>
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
                    {isRevision ? t('确认更新', 'Confirm update') : t('记下', 'Save')}
                  </button>
                )}
              </div>
            )}
          </article>
        );
      })}
    </section>
  );
}
