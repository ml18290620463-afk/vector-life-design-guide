import type { Direction, Progress } from '../../types/futureDirection';
import { saveDirection, updateProgress } from '../../services/futureRepository';

export function changeVisibility(target: Direction | Progress) {
  return 'notes' in target
    ? updateProgress(target, { kind: 'visibility' })
    : saveDirection(
        {
          id: target.id,
          title: target.title,
          why: target.why,
          aiVisibility: target.aiVisibility === 'private' ? 'allowed' : 'private',
        },
        target.updatedAt,
      );
}

type VisibilityProps = {
  target: Direction | Progress;
  language: 'zh' | 'en';
  busy: boolean;
};

export function VisibilityButton({
  target,
  language,
  busy,
  open,
}: VisibilityProps & { open: () => void }) {
  const allowed = target.aiVisibility === 'allowed';
  return (
    <label className="future-privacy">
      <input
        type="checkbox"
        checked={allowed}
        disabled={busy}
        onChange={open}
      />
      <span>{language === 'zh' ? '允许 AI 可见' : 'Allow AI access'}</span>
    </label>
  );
}
