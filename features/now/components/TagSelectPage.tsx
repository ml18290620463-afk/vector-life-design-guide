import { useSystemClose } from '../../../hooks/useSystemClose';
import { useAvatarLanguage } from '../../../hooks/useSharedLanguage';
import React, { useId, useState, useRef, useLayoutEffect } from 'react';
import { ArrowLeft, Plus, Check, MinusCircle } from 'lucide-react';
import { CONFIG } from '../constants/config';
import { EVENT_TAGS, EVENT_TAG_HINTS, MOOD_TAGS, tagLabel, tagHint } from '../constants/tags';
import { readAnchorGroups, writeAnchorGroups, type AnchorGroups } from '../state/nowStorage';
import type { NowDraft } from '../types/now';

import './tagSelect.css';

type Group = keyof AnchorGroups;
const defaults = { mood: MOOD_TAGS, event: EVENT_TAGS.filter((tag) => tag !== '自定义锚点') };
const limits = { mood: CONFIG.MAX_MOOD_TAGS, event: CONFIG.MAX_EVENT_TAGS };
const keys = { mood: 'mood_tags', event: 'event_tags' } as const;

interface TagSelectPageProps {
  allowCustomTags?: boolean;
  draft: NowDraft;
  setDraft: (updater: NowDraft | ((draft: NowDraft) => NowDraft)) => void;
  onBack: () => void;
  showToast: (message: string) => void;
}

export const TagSelectPage: React.FC<TagSelectPageProps> = ({
  allowCustomTags = true,
  draft,
  setDraft,
  onBack,
  showToast,
}) => {
  const { language, t } = useAvatarLanguage();
  const hintId = useId();
  const [preview, setPreview] = useState<string | null>(null);
  const [selected, select] = useState({ mood: draft.mood_tags, event: draft.event_tags });
  const [groups, setGroups] = useState(readAnchorGroups);
  const [adding, setAdding] = useState<Group | null>(null);
  const [managing, setManaging] = useState(false);
  const [removing, setRemoving] = useState<{ group: Group; tag: string } | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const touchTag = useRef<string | null>(null);
  const labels = { mood: t('心情', 'Mood'), event: t('事件', 'Event') };
  const editable = (group: Group) => groups[group].filter((tag) => !defaults[group].includes(tag));
  const hasCustom = editable('mood').length + editable('event').length > 0;
  useLayoutEffect(() => {
    back.current?.focus({ preventScroll: true });
  }, []);
  useLayoutEffect(() => {
    if (adding) input.current?.focus();
  }, [adding]);
  const unfinished = useRef<Partial<Record<Group, string>>>({});
  const reset = () => {
    setError('');
    setText('');
    setRemoving(null);
    setAdding(null);
    if (trigger.current?.isConnected) trigger.current.focus({ preventScroll: true });
    else back.current?.focus({ preventScroll: true });
  };
  const leave = () => {
    if (adding) unfinished.current[adding] = text;
    if (adding || removing) reset();
    else if (managing) setManaging(false);
    else onBack();
  };
  const update = (group: Group, values: string[]) => {
    select((prev) => ({ ...prev, [group]: values }));
    setDraft((prev) => ({ ...prev, [keys[group]]: values }));
  };
  const toggle = (group: Group, tag: string) => {
    const values = selected[group];
    if (values.includes(tag))
      update(
        group,
        values.filter((item) => item !== tag),
      );
    else if (values.length >= limits[group]) showToast(t('最多选择 3 个', 'Choose up to 3'));
    else update(group, [...values, tag]);
  };
  const persist = (next: AnchorGroups) => {
    if (!allowCustomTags) return false;
    if (!writeAnchorGroups(next)) {
      setError(t('未能保存标签，请重试', 'Could not save tags. Try again.'));
      return false;
    }
    setGroups(next);
    return true;
  };
  const add = (event: React.FormEvent) => {
    event.preventDefault();
    if (!adding || !allowCustomTags) return;
    const tag = text.trim();
    if (Array.from(tag).length < 2 || Array.from(tag).length > 12)
      return setError(t('标签需为 2～12 字', 'Use 2–12 characters'));
    if ([...defaults[adding], ...groups[adding], ...selected[adding]].includes(tag))
      return setError(t('标签已存在', 'This tag already exists.'));
    if (selected[adding].length >= limits[adding])
      return setError(t('最多选择 3 个标签', 'Select up to 3 tags.'));
    if (!persist({ ...groups, [adding]: [...groups[adding], tag] })) return;
    toggle(adding, tag);
    reset();
  };
  const remove = () => {
    if (!removing) return;
    const { group, tag } = removing;
    const next = { ...groups, [group]: groups[group].filter((item) => item !== tag) };
    if (!persist(next)) return;
    if (selected[group].includes(tag))
      update(
        group,
        selected[group].filter((item) => item !== tag),
      );
    reset();
    back.current?.focus();
    if (editable('mood').length + editable('event').length === 1) setManaging(false);
  };

  const dismiss = () => {
    if (preview !== null) setPreview(null);
    else leave();
  };
  const previewEvents = (tag: string): React.DOMAttributes<HTMLButtonElement> => {
    const close = () => setPreview((open) => (open === tag ? null : open));
    return {
      onPointerEnter: (event) => {
        if (event.pointerType !== 'touch') setPreview(tag);
      },
      onPointerLeave: (event) => {
        if (event.pointerType !== 'touch') close();
      },
      onPointerDown: (event) => {
        touchTag.current = event.pointerType === 'touch' ? tag : null;
      },
      onPointerCancel: () => {
        touchTag.current = null;
        close();
      },
      onFocus: (event) => {
        if (event.currentTarget.matches(':focus-visible')) {
          setPreview(tag);
          event.currentTarget.scrollIntoView({ block: 'nearest' });
        }
      },
      onBlur: close,
    };
  };
  useSystemClose(true, dismiss);
  React.useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (
        event.key !== 'Escape' ||
        event.isComposing ||
        event.defaultPrevented ||
        event.keyCode === 229
      )
        return;
      event.preventDefault();
      dismiss();
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  });
  return (
    <main
      className="now-page now-tags-page"
      data-navigation-level="detail"
      lang={language}
      onPointerDownCapture={(event) => {
        if (!(event.target as Element).closest('[aria-describedby]')) setPreview(null);
      }}
    >
      <header className="tag-select-head">
        <button ref={back} type="button" onClick={leave} aria-label={t('返回', 'Back')}>
          <ArrowLeft size={20} />
        </button>
        <h1>{managing ? t('管理标签', 'Manage tags') : t('选择标签', 'Choose tags')}</h1>
        {allowCustomTags && hasCustom && !adding && !managing && (
          <button
            type="button"
            onClick={() => {
              setRemoving(null);
              setError('');
              setManaging(true);
            }}
          >
            {t('管理', 'Manage')}
          </button>
        )}
      </header>
      <div className="tag-select-body">
        {(['mood', 'event'] as const).map((group) => {
          const values = selected[group];
          const tags = managing
            ? editable(group)
            : [...new Set([...defaults[group], ...groups[group], ...values])];
          if (!tags.length) return null;
          return (
            <section key={group} aria-label={labels[group]}>
              <div className="tag-select-heading">
                <h2>{labels[group]}</h2>
                {!managing && (
                  <small>
                    {values.length} / {limits[group]}
                  </small>
                )}
                {allowCustomTags && !managing && !adding && (
                  <button
                    type="button"
                    aria-label={
                      group === 'mood'
                        ? t('为心情添加自定义锚点', 'Add a mood tag')
                        : t('为事件添加自定义锚点', 'Add an event tag')
                    }
                    onClick={(event) => {
                      trigger.current = event.currentTarget;
                      setText(unfinished.current[group] ?? '');
                      delete unfinished.current[group];
                      setAdding(group);
                    }}
                  >
                    <Plus size={15} />
                    {t('自定义', 'Custom')}
                  </button>
                )}
              </div>
              {adding === group && (
                <form className="tag-select-form" onSubmit={add}>
                  <input
                    ref={input}
                    aria-label={t('自定义标签', 'Custom tag')}
                    aria-invalid={Boolean(error)}
                    placeholder={t('输入 2～12 字', '2–12 characters')}
                    value={text}
                    onChange={(event) => {
                      setText(event.target.value);
                      setError('');
                    }}
                  />
                  <button type="button" onClick={reset}>
                    {t('取消', 'Cancel')}
                  </button>
                  <button type="submit">{t('添加', 'Add')}</button>
                  {error && <span role="alert">{error}</span>}
                </form>
              )}
              {removing?.group === group && (
                <div className="tag-select-confirm">
                  <p>
                    {t(
                      `从${labels[group]}移除「${removing.tag}」？已保存的记录不会改变。`,
                      `Remove “${removing.tag}” from ${labels[group]}? Saved entries will stay unchanged.`,
                    )}
                  </p>
                  <button type="button" onClick={reset}>
                    {t('取消', 'Cancel')}
                  </button>
                  <button type="button" onClick={remove}>
                    {t('确认移除', 'Remove')}
                  </button>
                  {error && <span role="alert">{error}</span>}
                </div>
              )}
              <div className="tag-select-options" data-group={group}>
                {tags.map((tag, index) => {
                  const hint =
                    group === 'event' && !managing && Object.hasOwn(EVENT_TAG_HINTS, tag);
                  const label = tagLabel(tag, language);
                  const checked = values.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      aria-pressed={managing ? undefined : checked}
                      aria-label={
                        managing
                          ? t(
                              `删除${labels[group]}自定义标签 ${label}`,
                              `Remove ${label} from ${labels[group]}`,
                            )
                          : label
                      }
                      aria-describedby={hint ? `${hintId}-${index}` : undefined}
                      data-preview={hint && preview === tag ? '' : undefined}
                      data-custom={defaults[group].includes(tag) ? undefined : ''}
                      {...(hint ? previewEvents(tag) : {})}
                      onClick={(event) => {
                        if (!managing) {
                          if (hint && touchTag.current === tag) {
                            touchTag.current = null;
                            setPreview(checked ? null : tag);
                            if (!checked) event.currentTarget.scrollIntoView({ block: 'nearest' });
                          }
                          toggle(group, tag);
                          setError('');
                          return;
                        }
                        trigger.current = event.currentTarget;
                        setRemoving({ group, tag });
                        setError('');
                      }}
                    >
                      <span className="tag-select-label">
                        {managing ? (
                          <MinusCircle size={15} />
                        ) : checked ? (
                          <Check size={15} />
                        ) : null}
                        {label}
                      </span>
                      {hint && (
                        <span id={`${hintId}-${index}`} role="tooltip">
                          {tagHint(tag, language)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </main>
  );
};
