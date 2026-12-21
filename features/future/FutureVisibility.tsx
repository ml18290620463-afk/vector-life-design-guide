import { useId } from 'react';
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
  target?: Direction | Progress;
  language: 'zh' | 'en';
  busy: boolean;
};

export function VisibilityButton({
  target,
  language,
  busy,
  run,
}: VisibilityProps & { run: (task: () => Promise<unknown>) => Promise<boolean> }) {
  const descriptionId = useId();
  if (!target) return null;
  const allowed = target.aiVisibility === 'allowed';
  const description =
    language === 'zh'
      ? '更改立即生效。已发送的内容无法撤回。'
      : 'Changes take effect immediately. Sent content cannot be recalled.';
  return (
    <label className="future-privacy" title={description}>
      <input
        type="checkbox"
        aria-describedby={descriptionId}
        checked={allowed}
        disabled={busy}
        onChange={() => void run(() => changeVisibility(target))}
      />
      <span>{language === 'zh' ? '允许分身参考' : 'Allow Avatar reference'}</span>
      <span hidden id={descriptionId}>
        {description}
      </span>
    </label>
  );
}
