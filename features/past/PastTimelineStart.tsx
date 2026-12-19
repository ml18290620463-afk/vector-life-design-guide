import { SilkIllustration } from '../../components/silk/SilkIllustration';
import type { Language } from '../../types';

export function PastTimelineStart({
  language,
  onOpenNow,
}: {
  language: Language;
  onOpenNow: () => void;
}) {
  return (
    <div className="past-start past-first-record">
      <SilkIllustration shape="review" />
      <p role="status">
        {language === 'zh' ? '过去，从未真正过去。' : 'The past is never truly past.'}
      </p>
      <button type="button" onClick={onOpenNow}>
        {language === 'zh' ? '去记录此刻' : 'Write in Now'}
      </button>
    </div>
  );
}
