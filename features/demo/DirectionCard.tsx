import type { Language } from '../../types';
import type { DemoDirection, DemoText } from './demoSeedData';

const text = (value: DemoText, language: Language) => value[language === 'en' ? 'en' : 'zh'];
const copy = (language: Language, zh: string, en: string) => (language === 'en' ? en : zh);

export function DirectionCard({
  direction,
  language,
  progressView,
  update,
  onSelect,
}: {
  direction: DemoDirection;
  progressView: boolean;
  update?: string;
  language: Language;
  onSelect: () => void;
}) {
  const latest = direction.progress[0];
  const status =
    direction.status === 'archived'
      ? copy(language, '已归档', 'Archived')
      : copy(language, '进行中', 'In progress');
  return (
    <button type="button" id={`demo-${direction.id}`} className="demo-direction" onClick={onSelect}>
      <span>
        {progressView ? (update ? copy(language, '刚刚', 'Just now') : latest?.date) : status}
      </span>
      <h2>{text(progressView ? direction.step : direction.title, language)}</h2>
      {progressView && <p>{update || (latest && text(latest.text, language))}</p>}
    </button>
  );
}
