import React, { useState } from 'react';
import type { CognitiveObject } from '../types';
import { selfMemoryVoice } from '../../../services/avatarMemoryVoice';

export function AvatarMemoryCandidateCard({
  memory,
  previousStatement,
  saving,
  hideActions,
  t,
  onInspect,
  onReject,
  onConfirm,
}: {
  memory: CognitiveObject;
  previousStatement: string | null;
  saving: boolean;
  hideActions: boolean;
  t: (zh: string, en?: string) => string;
  onInspect: () => void;
  onReject: () => void;
  onConfirm: (aiVisible: boolean) => void;
}) {
  const [allowAI, setAllowAI] = useState(false);
  const isRevision = Boolean(memory.pendingRevision);
  return (
    <article className="avatar-library__candidate">
      <small className="avatar-library__candidate-status">
        {isRevision ? t('修订待确认', 'Revision pending review') : t('待确认')}
      </small>
      {isRevision ? (
        <div className="avatar-library__revision-pair">
          <div>
            <strong>{t('此前看法', 'Before')}</strong>
            <p>{previousStatement ?? t('原有认识', 'Previous view')}</p>
          </div>
          <div>
            <strong>{t('最新认识', 'Now')}</strong>
            <button
              type="button"
              className="avatar-library__candidate-statement"
              onClick={onInspect}
            >
              {selfMemoryVoice(memory.statement)}
            </button>
          </div>
          <small>{memory.pendingRevision!.reason}</small>
        </div>
      ) : (
        <button
          type="button"
          className="avatar-library__candidate-statement"
          onClick={onInspect}
        >
          {selfMemoryVoice(memory.statement)}
        </button>
      )}
      <label className="avatar-inbox-proposals__visibility" hidden={hideActions}>
        <input
          type="checkbox"
          checked={allowAI}
          disabled={saving}
          onChange={(event) => setAllowAI(event.target.checked)}
        />
        <span>{t('允许 AI 可见', 'Allow AI access')}</span>
      </label>
      <div className="avatar-library__candidate-actions" hidden={hideActions}>
        <button type="button" disabled={saving} onClick={onReject}>
          {isRevision ? t('保留原说法', 'Keep original') : t('忽略')}
        </button>
        <button
          type="button"
          className="avatar-library__candidate-confirm"
          disabled={saving}
          onClick={() => onConfirm(allowAI)}
        >
          {isRevision ? t('确认更新', 'Confirm update') : t('确认记住')}
        </button>
      </div>
    </article>
  );
}
