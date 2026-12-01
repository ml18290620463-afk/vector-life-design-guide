import React from 'react';
import { useAvatarLanguage } from '../../../hooks/useSharedLanguage';

export function AvatarModelStatus({ hasLocalModel, general, semanticRecallEnabled, semanticRecallStatus, onToggleSemanticRecall, onOpenSettings }: {
  hasLocalModel: boolean;
  general: boolean;
  semanticRecallEnabled: boolean;
  semanticRecallStatus: 'idle' | 'loading' | 'ready' | 'failed';
  onToggleSemanticRecall: (enabled: boolean) => void;
  onOpenSettings: () => void;
}) {
  const { t } = useAvatarLanguage();
  return <>
        {!hasLocalModel && <section role="status">
          <span>{t('本机尚未连接模型，可继续查看本地记忆和记录。', 'No model is configured on this device. Your local memories and records remain available.')}</span>{' '}
          <button type="button" onClick={onOpenSettings}>{t('分身模型设置', 'Avatar model settings')}</button>
        </section>}
        {general && <details className="avatar-semantic-recall">
          <summary>{t('本地语义检索', 'Local semantic search')}</summary>
          <label>
            <input type="checkbox" checked={semanticRecallEnabled} onChange={(event) => onToggleSemanticRecall(event.target.checked)} />
            {t('启用本地语义检索', 'Enable local semantic search')}
          </label>
          <small>{t('首次需下载约 37 MB，下载后离线可用；模型针对中文优化，英文优先使用关键词检索。', 'First use downloads about 37 MB; then it works offline. The model is optimized for Chinese; prefer keyword search for English.')}</small>
          {semanticRecallStatus === 'loading' && <small role="status">{t('正在加载本地语义模型（最多等待 15 秒）…', 'Loading local semantic model (up to 15 seconds)…')}</small>}
          {semanticRecallStatus === 'ready' && <small role="status">{t('本地语义检索已就绪。', 'Local semantic search is ready.')}</small>}
          {semanticRecallStatus === 'failed' && <small role="status">{t('语义检索暂不可用，已改用关键词检索。', 'Semantic search is unavailable; using keyword search.')}</small>}
        </details>}
  </>;
}
