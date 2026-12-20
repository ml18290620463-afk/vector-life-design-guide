import { ChevronRight } from 'lucide-react';
import { selfMemoryVoice } from '../../../services/avatarMemoryVoice';
import type { CognitiveObject } from '../types';

export function AvatarMemoryCandidateCard({
  memory,
  onInspect,
  saving,
}: {
  memory: CognitiveObject;
  onInspect: () => void;
  saving: boolean;
}) {
  return (
    <article className="avatar-library__candidate">
      <button type="button" className="avatar-library__row" disabled={saving} onClick={onInspect}>
        <span className="avatar-library__row-content">
          <span>{selfMemoryVoice(memory.statement)}</span>
        </span>
        <ChevronRight size={16} aria-hidden="true" />
      </button>
    </article>
  );
}
