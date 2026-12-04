import React from 'react';
import type { AvatarRecallMemory, AvatarStructuredInsight } from '../state/avatarInsightRules';

export const AvatarRecallPanel: React.FC<{
  memories: AvatarRecallMemory[];
  onSelectEntry?: (entryId: string) => void;
}> = ({ memories, onSelectEntry }) => {
  const top = memories.slice(0, 2);
  return (
    <aside className="now-avatar-recall" aria-label="已找到">
      <div className="now-avatar-recall__head">
        <span>已找到</span>
        <strong>{memories.length}</strong>
      </div>
      {top.map((memory) => (
        <button
          key={memory.id}
          type="button"
          className="now-avatar-recall__item"
          onClick={() => onSelectEntry?.(memory.sourceEntryId)}
          disabled={!onSelectEntry}
          aria-label={`查看原始记录：${memory.title}`}
        >
          <span className="now-avatar-recall__title">{memory.title}</span>
          <time dateTime={new Date(memory.createdAt).toISOString()}>
            {new Date(memory.createdAt).toLocaleDateString('zh-CN')}
          </time>
          <span>{memory.excerpt}</span>
          <small>可查看来源</small>
        </button>
      ))}
    </aside>
  );
};

export const AvatarInsightPanel: React.FC<{
  insight: AvatarStructuredInsight;
  evidence?: AvatarRecallMemory[];
  onSelectEntry?: (entryId: string) => void;
}> = ({ insight, evidence = [], onSelectEntry }) => {
  const rows = [
    ['事实', insight.fact],
    ['行动', insight.action],
    ['感受', insight.feeling],
    ['想法', insight.thought],
    ['结果', insight.result],
  ].filter(([, value]) => Boolean(value));
  const tags = [...insight.moodTags, ...insight.eventTags];
  return (
    <aside className="now-avatar-insight" aria-label="已识别">
      <div className="now-avatar-insight__head">
        <span>已识别</span>
        <strong>{insight.completeness}%</strong>
      </div>
      <div className="now-avatar-insight__evidence" aria-label="洞察依据">
        {insight.evidenceEntryIds.length > 0 ? (
          <>
            <span>{insight.evidenceEntryIds.length} 条来源</span>
            {evidence
              .filter((memory) => insight.evidenceEntryIds.includes(memory.sourceEntryId))
              .slice(0, 2)
              .map((memory) => (
                <button
                  key={memory.sourceEntryId}
                  type="button"
                  onClick={() => onSelectEntry?.(memory.sourceEntryId)}
                  disabled={!onSelectEntry}
                >
                  {memory.title}
                </button>
              ))}
          </>
        ) : (
          <span>等待来源</span>
        )}
      </div>
      {rows.length > 0 ? (
        <div className="now-avatar-insight__rows">
          {rows.map(([label, value]) => (
            <p key={label}>
              <span>{label}</span>
              {value}
            </p>
          ))}
        </div>
      ) : (
        <p className="now-avatar-insight__empty">继续输入</p>
      )}
      {tags.length > 0 && (
        <div className="now-avatar-insight__tags">
          {tags.map((tag) => (
            <span key={tag}>{tag}</span>
          ))}
        </div>
      )}
    </aside>
  );
};
