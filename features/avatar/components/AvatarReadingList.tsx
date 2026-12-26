import { MoreHorizontal } from 'lucide-react';
import type { Reading } from '../../../services/avatarReadings';
import { useAvatarLanguage } from '../../../hooks/useSharedLanguage';

export function AvatarReadingList({
  rows,
  onAsk,
  onManage,
  empty,
}: {
  rows: Reading[];
  onAsk?: (r: Reading) => void;
  onManage?: (id: string) => void;
  empty: string;
}) {
  const { t } = useAvatarLanguage();
  if (!rows.length)
    return (
      <p className="avatar-library__empty" role="status">
        {empty}
      </p>
    );
  return (
    <ul className="avatar-readings">
      {rows.map((row) => (
        <li key={row.id}>
          <button
            type="button"
            className="avatar-reading"
            onClick={() => onAsk?.(row)}
            aria-label={row.text + ' · ' + t('在对话中追问', 'Ask in chat')}
          >
            {row.text}
          </button>
          {onManage && (
            <button
              type="button"
              aria-label={t('管理', 'Manage') + ' · ' + row.text}
              onClick={() => onManage(row.id)}
            >
              <MoreHorizontal size={17} />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
