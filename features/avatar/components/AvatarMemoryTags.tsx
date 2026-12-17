import { useState } from 'react';
import { useAvatarLanguage } from '../../../hooks/useSharedLanguage';

const visibleTagCount = 6;

export function AvatarMemoryTags({
  tags,
  selectedTag,
  onSelect,
}: {
  tags: string[];
  selectedTag: string | null;
  onSelect: (tag: string | null) => void;
}) {
  const { t } = useAvatarLanguage();
  const [showAllTags, setShowAllTags] = useState(false);
  const displayedTags = showAllTags ? tags : tags.slice(0, visibleTagCount);
  if (selectedTag && tags.includes(selectedTag) && !displayedTags.includes(selectedTag)) {
    displayedTags[displayedTags.length - 1] = selectedTag;
  }
  return (
    <div
      role="group"
      className="avatar-library__tags"
      aria-label={t('按记录标签筛选', 'Filter by record tag')}
    >
      <button type="button" aria-pressed={selectedTag === null} onClick={() => onSelect(null)}>
        {t('全部标签', 'All tags')}
      </button>
      {displayedTags.map((tag) => (
        <button
          key={tag}
          type="button"
          aria-pressed={selectedTag === tag}
          onClick={() => onSelect(selectedTag === tag ? null : tag)}
        >
          #{tag}
        </button>
      ))}
      {tags.length > visibleTagCount && (
        <button
          type="button"
          aria-expanded={showAllTags}
          onClick={() => setShowAllTags((prev) => !prev)}
        >
          {showAllTags
            ? t('收起标签', 'Show fewer')
            : t(
                `更多标签 (+${tags.length - visibleTagCount})`,
                `More (+${tags.length - visibleTagCount})`,
              )}
        </button>
      )}
    </div>
  );
}
