import { useMemo, useRef, useState } from 'react';
import { ChevronDown, Link2 } from 'lucide-react';
import type { DiaryEntry, Language } from '../../types';
import { splitEntryContent } from '../../lib/entryContent';

const batch = 12;
const summary = (entry: DiaryEntry) => splitEntryContent(entry.content).body || entry.title || '';
const lookup = '__vector_lookup_source__';

export function PrincipleSourcePreview({
  entry,
  language,
}: {
  entry: DiaryEntry;
  language: Language;
}) {
  const zh = language === 'zh';
  const body = summary(entry);
  return (
    <details className="principle-source-preview">
      <summary>
        <ChevronDown size={14} aria-hidden />
        <span>{zh ? '原记录' : 'Original entry'}</span>
        <span>{body.slice(0, 80) || (zh ? '素材记录' : 'Media entry')}</span>
      </summary>
      <time dateTime={new Date(entry.createdAt).toISOString()}>
        {new Date(entry.createdAt).toLocaleString(language)}
      </time>
      {body && <p>{body}</p>}
      {entry.supplements?.map((s) => (
        <p key={s.id}>{s.content}</p>
      ))}
    </details>
  );
}

export function PrincipleSourcePicker({
  entries,
  selected,
  choose,
  language,
  busy,
}: {
  entries: DiaryEntry[];
  selected?: DiaryEntry;
  choose: (id: string) => void;
  language: Language;
  busy: boolean;
}) {
  const zh = language === 'zh';
  const [search, setSearch] = useState(false);
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(batch);
  const select = useRef<HTMLSelectElement>(null);
  const recent = entries.slice(0, batch);
  if (selected && !recent.includes(selected)) recent.unshift(selected);
  const matches = useMemo(() => {
    if (!search) return [];
    const key = query.trim().toLocaleLowerCase();
    const results: DiaryEntry[] = [];
    for (const entry of entries) {
      if (
        !key ||
        [
          entry.title,
          entry.content,
          ...(entry.tags ?? []),
          ...(entry.supplements ?? []).map((s) => s.content),
        ].some((v) => v?.toLocaleLowerCase().includes(key))
      ) {
        results.push(entry);
        if (results.length > limit) break;
      }
    }
    return results;
  }, [entries, search, limit, query]);
  const close = () => {
    setSearch(false);
    setQuery('');
    setLimit(batch);
    select.current?.focus();
  };
  return (
    <>
      <label className="principle-writing__source" data-linked={selected ? true : undefined}>
        <Link2 size={16} aria-hidden />
        <span aria-hidden>
          {selected ? (zh ? '更换来源' : 'Change source') : zh ? '关联经历' : 'Link entry'}
        </span>
        <select
          aria-label={zh ? '来源记录' : 'Source record'}
          value={selected?.id ?? ''}
          disabled={busy}
          ref={select}
          onChange={(event) => {
            const id = event.target.value;
            if (id === lookup) {
              setSearch(true);
              return;
            }
            choose(id);
            close();
          }}
        >
          <option value="">{zh ? '不关联经历' : 'No linked entry'}</option>
          {recent.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {new Date(entry.createdAt).toLocaleString(language)} · {summary(entry).slice(0, 32)}
            </option>
          ))}
          {entries.length > batch && (
            <option value={lookup}>{zh ? '搜索全部经历…' : 'Search all entries…'}</option>
          )}
        </select>
      </label>
      {search && (
        <div
          role="group"
          className="principle-lookup"
          aria-label={zh ? '查找经历' : 'Find an entry'}
        >
          <div>
            <input
              type="search"
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setLimit(batch);
              }}
              aria-label={zh ? '搜索全部经历' : 'Search all entries'}
              placeholder={zh ? '输入关键词或标签' : 'Search text or tags'}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                if (e.key === 'Enter') e.preventDefault();
                if (e.key === 'Escape') {
                  e.preventDefault();
                  e.stopPropagation();
                  close();
                }
              }}
            />
            <button type="button" onClick={close}>
              {zh ? '取消' : 'Cancel'}
            </button>
          </div>
          <ul>
            {!matches.length && <li role="status">{zh ? '没有匹配的经历' : 'No matches'}</li>}
            {matches.slice(0, limit).map((entry) => (
              <li key={entry.id}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    choose(entry.id);
                    close();
                  }}
                >
                  <time>{new Date(entry.createdAt).toLocaleDateString(language)}</time>
                  <span>{summary(entry).slice(0, 100) || (zh ? '素材记录' : 'Media entry')}</span>
                </button>
              </li>
            ))}
            {matches.length > limit && (
              <li>
                <button type="button" onClick={() => setLimit((n) => n + batch)}>
                  {zh ? '显示更多' : 'Show more'}
                </button>
              </li>
            )}
          </ul>
        </div>
      )}
    </>
  );
}
