import { useId, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import type { DiaryEntry, Language } from '../../types';
import type { PastFilters } from '../mobile/pastSearch';

interface PastTimelineSearchProps {
  language: Language;
  query: string;
  onQuery: (value: string) => void;
  onSubmitSearch: () => void;
  entries: DiaryEntry[];
  filters: PastFilters;
  showFilters: boolean;
  initialOpen?: boolean;
  onOpenChange: (open: boolean) => void;
  onFilter: (value: PastFilters) => void;
}

export function PastTimelineSearch({
  language,
  query,
  onQuery,
  onSubmitSearch,
  entries,
  filters,
  showFilters,
  initialOpen = false,
  onOpenChange,
  onFilter,
}: PastTimelineSearchProps) {
  const zh = language === 'zh';
  const [open, setOpen] = useState(initialOpen);
  const search = useRef<HTMLInputElement>(null);
  const summary = useRef<HTMLElement>(null);
  const start = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const invalidRange = Boolean(filters.from && filters.to && filters.from > filters.to);
  const dateProps = invalidRange ? { 'aria-invalid': true, 'aria-describedby': errorId } : {};
  const tags = useMemo(
    () => Array.from(new Set(entries.flatMap((entry) => entry.tags ?? []))).sort(),
    [entries],
  );
  const count = Object.values(filters).filter(Boolean).length;
  const clearSearch = () => {
    onQuery('');
    search.current?.focus({ preventScroll: true });
  };
  return (
    <div className="mobile-past-search-row">
      <div className="mobile-past-search">
        <Search size={16} strokeWidth={1.65} aria-hidden="true" />
        <input
          ref={search}
          type="text"
          enterKeyHint="search"
          aria-label={zh ? '搜索记录' : 'Search records'}
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.keyCode === 229) return;
            if (event.key === 'Escape' && query) clearSearch();
            if (event.key !== 'Enter' || event.repeat) return;
            event.preventDefault();
            if (invalidRange) {
              const disclosure = start.current?.closest('details');
              if (disclosure) disclosure.open = true;
              start.current?.focus();
              return;
            }
            setOpen(false);
            onSubmitSearch();
          }}
          placeholder={zh ? '搜索关键词或标签' : 'Search keywords or tags'}
        />
        {query && (
          <button
            type="button"
            className="mobile-past-search__clear"
            aria-label={zh ? '清除搜索' : 'Clear search'}
            onClick={clearSearch}
          >
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Escape from any filter closes the native disclosure and restores focus to its summary. */}
      <details
        className="past-search-filters"
        hidden={!showFilters}
        open={open}
        onToggle={(event) => {
          setOpen(event.currentTarget.open);
          onOpenChange(event.currentTarget.open);
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || !event.currentTarget.open || event.nativeEvent.isComposing)
            return;
          event.preventDefault();
          event.currentTarget.open = false;
          summary.current?.focus({ preventScroll: true });
        }}
      >
        <summary ref={summary}>
          {zh ? '筛选' : 'Filter'}
          {count > 0 && <span>{count}</span>}
          <ChevronDown size={14} strokeWidth={1.6} aria-hidden="true" />
        </summary>
        <div className="past-search-filters__fields">
          <label>
            {zh ? '开始日期' : 'From'}
            <input
              {...dateProps}
              type="date"
              ref={start}
              value={filters.from}
              onChange={(event) => onFilter({ ...filters, from: event.target.value })}
            />
          </label>
          <label>
            {zh ? '结束日期' : 'To'}
            <input
              {...dateProps}
              type="date"
              value={filters.to}
              onChange={(event) => onFilter({ ...filters, to: event.target.value })}
            />
          </label>
          <label>
            {zh ? '标签' : 'Tag'}
            <select
              value={filters.tag}
              onChange={(event) => onFilter({ ...filters, tag: event.target.value })}
            >
              <option value="">{zh ? '全部标签' : 'All tags'}</option>
              {tags.map((tag) => (
                <option key={tag}>{tag}</option>
              ))}
            </select>
          </label>
          <label>
            {zh ? '素材类型' : 'Attachment'}
            <select
              value={filters.material}
              onChange={(event) => onFilter({ ...filters, material: event.target.value })}
            >
              <option value="">{zh ? '全部类型' : 'All types'}</option>
              <option value="text">{zh ? '纯文字' : 'Text only'}</option>
              <option value="image">{zh ? '图片' : 'Images'}</option>
              <option value="audio">{zh ? '音频' : 'Audio'}</option>
              <option value="video">{zh ? '视频' : 'Video'}</option>
              <option value="link">{zh ? '链接' : 'Links'}</option>
            </select>
          </label>
        </div>
        {invalidRange && (
          <p role="alert" id={errorId}>
            {zh ? '开始日期不能晚于结束日期。' : 'The start date cannot be after the end date.'}
          </p>
        )}
        {count > 0 && (
          <button
            type="button"
            onClick={() => {
              onFilter({ from: '', to: '', tag: '', material: '' });
              summary.current?.focus({ preventScroll: true });
            }}
          >
            {zh ? '清除筛选' : 'Clear filters'}
          </button>
        )}
      </details>
    </div>
  );
}
