import { PastSupplements } from '../../components/PastSupplements';

import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronLeft, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { SilkModal } from '../../components/silk/SilkModal';
import { formatEntryDateTime } from '../../lib/dateFormat';
import type { DiaryEntry, Language } from '../../types';
import { PastEntryMedia } from '../../components/PastEntryMedia';
import { PastEntryBody, PastEntryTags, PastEntryTitle } from '../../components/PastEntryText';
import { splitEntryContent } from '../../lib/entryContent';
import { getPastSearchMatch } from './pastSearch';

interface MobilePastTimelineEntryProps {
  onAppendSupplement?: (
    entryId: string,
    content: string,
    supplementId: string,
    aiVisibility: 'private' | 'allowed',
  ) => Promise<void>;
  onChangeAIVisibility?: (entryId: string, aiVisibility: 'private' | 'allowed') => Promise<void>;
  draftPassword?: string | null;
  searchQuery?: string;
  searchMatchKind?: 'exact' | 'related';
  entry: DiaryEntry;
  dayLabel?: string;
  highlight?: boolean;
  initialExpanded?: boolean;
  language: Language;
  selectionMode?: boolean;
  selected?: boolean;
  extracting?: boolean;
  onExtract?: () => void;
  savedPrinciple?: { id?: string; text: string };
  onDismissSavedPrinciple?: () => void;
  onOpenSavedPrinciple?: (id?: string) => void;
  onToggleSelection?: (id: string) => void;
}

export const MobilePastTimelineEntry: React.FC<MobilePastTimelineEntryProps> = ({
  entry,
  dayLabel,
  onAppendSupplement,
  onChangeAIVisibility,
  draftPassword,
  searchQuery = '',
  searchMatchKind = 'exact',
  highlight = false,
  initialExpanded = false,
  language,
  selectionMode = false,
  selected = false,
  extracting = false,
  onExtract,
  savedPrinciple,
  onDismissSavedPrinciple,
  onOpenSavedPrinciple,
  onToggleSelection,
}) => {
  const [expanded, setExpanded] = useState(initialExpanded);
  const [supplementOpenCount, setSupplementOpenCount] = useState(0);
  const [visibilityOnly, setVisibilityOnly] = useState(false);
  const [selectedText, setSelectedText] = useState('');
  const [hasDraft, setHasDraft] = useState(false);
  const [returnTo, setReturnTo] = useState<'menu' | 'supplement' | 'extract' | null>(null);
  const [quote, setQuote] = useState('');
  const editFromReader = (access: boolean) => {
    setReturnTo(access && onAppendSupplement ? 'menu' : 'supplement');
    setQuote(access ? '' : selectedText);
    resumeOffset.current = readingBody.current?.scrollTop;
    selectedSupplement.current = undefined;
    if (savedPrinciple) onDismissSavedPrinciple?.();
    setVisibilityOnly(access);
    setReading(false);
    setSupplementOpenCount((n) => n + 1);
  };
  const readingButton = useRef<HTMLButtonElement>(null);
  const [reading, setReading] = useState(false);
  const zh = language === 'zh';
  const draftHint =
    hasDraft && onAppendSupplement ? (zh ? '有补充草稿' : 'Supplement draft available') : undefined;
  const detailLabel = zh ? '记录详情' : 'Entry details';
  const contentId = useId();
  const date = new Date(entry.createdAt);
  const dateTime = Number.isNaN(date.getTime()) ? undefined : date.toISOString();
  const dateLabel = Number.isNaN(date.getTime())
    ? entry.title
    : date.toLocaleTimeString(language === 'zh' ? 'zh-CN' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit',
      });
  const body = splitEntryContent(entry.content).body;
  const searchMatch = getPastSearchMatch(entry, searchQuery, language);
  const readingBody = useRef<HTMLDivElement>(null);
  const canQuote = reading && !!onAppendSupplement && !extracting;
  useEffect(() => {
    if (!canQuote) return;
    const capture = () => {
      const selection = window.getSelection();
      const source = readingBody.current?.querySelector('.past-reading__text');
      const inside =
        selection &&
        !selection.isCollapsed &&
        source?.contains(selection.anchorNode) &&
        source.contains(selection.focusNode);
      setSelectedText(inside ? selection.toString().trim() : '');
    };
    document.addEventListener('selectionchange', capture);
    return () => {
      document.removeEventListener('selectionchange', capture);
      setSelectedText('');
    };
  }, [canQuote]);
  const savedPrincipleRef = useRef<HTMLElement>(null);
  const resumeOffset = useRef<number | undefined>(undefined);
  const closeReading = () => {
    setReading(false);
    if (savedPrinciple) onDismissSavedPrinciple?.();
  };
  useLayoutEffect(() => {
    if (!extracting && reading && savedPrinciple?.text && savedPrincipleRef.current) {
      resumeOffset.current = undefined;
      const target = savedPrincipleRef.current;
      const frame = requestAnimationFrame(() => {
        target.scrollIntoView({ block: 'center', behavior: 'auto' });
      });
      return () => cancelAnimationFrame(frame);
    }
    if (!extracting && reading && readingBody.current && resumeOffset.current != null) {
      readingBody.current.scrollTop = resumeOffset.current;
      resumeOffset.current = undefined;
    }
  }, [extracting, reading, savedPrinciple?.id, savedPrinciple?.text]);
  const selectedSupplement = useRef<string | undefined>(undefined);
  useLayoutEffect(() => {
    const scroller = readingBody.current;
    const id = selectedSupplement.current;
    if (!reading || !scroller || !id) return;
    const target = Array.from(scroller.querySelectorAll<HTMLElement>('[data-supplement-id]')).find(
      (node) => node.dataset.supplementId === id,
    );
    if (target) {
      const top = target.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
      scroller.scrollTop = Math.max(0, scroller.scrollTop + top - 20);
      selectedSupplement.current = undefined;
    }
  }, [reading, entry.supplements]);
  const revealSearchMatch = () => {
    if (!searchMatch) return;
    if (interactive && searchMatch.target !== 'material') {
      readEntry(searchMatch.target === 'supplement' ? searchMatch.id : undefined);
      return;
    }
    if (searchMatch.target === 'body') setExpanded(true);
    window.setTimeout(() => {
      const selector =
        searchMatch.target === 'supplement'
          ? `[data-supplement-id="${CSS.escape(searchMatch.id ?? '')}"]`
          : searchMatch.target === 'material'
            ? `[data-material-id="${CSS.escape(searchMatch.id ?? '')}"]`
            : '.mobile-past-timeline__fold-content';
      contentRef.current
        ?.closest('article')
        ?.querySelector(selector)
        ?.scrollIntoView({
          block: 'center',
          behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
            ? 'instant'
            : 'smooth',
        });
    }, 0);
  };
  const contentRef = useRef<HTMLDivElement>(null);
  const [canExpand, setCanExpand] = useState(body.length > 100 || body.split('\n').length > 3);
  useEffect(() => {
    const paragraph = contentRef.current?.querySelector('p');
    if (!paragraph) return;
    const measure = () => {
      if (expanded || !paragraph.clientHeight) return;
      setCanExpand(paragraph.scrollHeight > paragraph.clientHeight + 1);
    };
    measure();
    const observer =
      typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure);
    observer?.observe(paragraph);
    return () => observer?.disconnect();
  }, [body, expanded]);

  const canSupplement = Boolean(onAppendSupplement || onChangeAIVisibility);
  const canExtract = Boolean(
    onExtract && !entry.isLocked && !(entry.unlockAt && entry.unlockAt > Date.now()),
  );
  const interactive = !selectionMode && (canSupplement || canExtract);
  const preview =
    interactive && searchMatch?.bodyMatch && body.includes(searchMatch.excerpt.trim())
      ? searchMatch
      : null;
  const supplementLabel = onAppendSupplement
    ? language === 'zh'
      ? '补充'
      : 'Add supplement'
    : language === 'zh'
      ? '可见范围'
      : 'Visibility';
  const readEntry = (supplementId?: string) => {
    setReturnTo(null);
    selectedSupplement.current = supplementId;
    // Safari does not focus buttons on tap. Return to this record after closing.
    readingButton.current?.focus({ preventScroll: true });
    setReading(true);
  };
  const handleCardClick = (event: React.MouseEvent<HTMLElement>) => {
    if (!interactive) return;
    const target = event.target as HTMLElement | null;
    if (!target || !event.currentTarget.contains(target)) return;
    if (target.closest('button, a, video, audio, input, textarea, select, label')) {
      return;
    }
    if (window.getSelection()?.toString()) return;
    readEntry(target.closest<HTMLElement>('[data-supplement-id]')?.dataset.supplementId);
  };

  const timestamp = (
    <time id={contentId + '-time'} className="past-record__date" dateTime={dateTime}>
      {dayLabel && <span className="past-record__day">{dayLabel} </span>}
      {dateLabel}
    </time>
  );

  return (
    <article
      data-expanded={expanded}
      data-long={canExpand}
      className={`mobile-past-timeline__item past-record ${interactive ? 'past-record--interactive' : ''} ${highlight ? 'mobile-past-timeline__item--latest' : ''} ${selectionMode ? 'mobile-past-timeline__item--selecting' : ''} ${selected ? 'mobile-past-timeline__item--selected' : ''}`}
    >
      {selectionMode && (
        <button
          type="button"
          className="mobile-past-timeline__checkbox"
          role="checkbox"
          aria-checked={selected}
          aria-describedby={contentId + '-time'}
          aria-label={
            language === 'zh' ? `选择${entry.title || '记录'}` : `Select ${entry.title || 'record'}`
          }
          onClick={() => onToggleSelection?.(entry.id)}
        >
          {selected && <Check aria-hidden="true" />}
        </button>
      )}
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
      <div className="mobile-past-timeline__reading-column" onClick={handleCardClick}>
        <div className="mobile-past-timeline__summary-row">
          <div className="mobile-past-timeline__summary-title">
            <span className="past-record__date-row">
              {interactive ? (
                <button
                  type="button"
                  ref={readingButton}
                  className="past-record__read"
                  aria-label={detailLabel}
                  aria-describedby={contentId + '-time'}
                  aria-haspopup="dialog"
                  onClick={() => readEntry()}
                >
                  {timestamp}
                </button>
              ) : (
                timestamp
              )}
            </span>
            <PastEntryTitle
              entry={entry}
              variant="mobile"
              language={language}
              showTimestamp={false}
            />
          </div>
          {!interactive && canExpand && (
            <button
              type="button"
              className="mobile-past-timeline__fold"
              aria-expanded={expanded}
              aria-controls={contentId}
              aria-label={
                expanded
                  ? language === 'zh'
                    ? '收起记录内容'
                    : 'Collapse record content'
                  : language === 'zh'
                    ? '展开记录内容'
                    : 'Expand record content'
              }
              onClick={() => setExpanded((current) => !current)}
            >
              <ChevronDown aria-hidden="true" />
            </button>
          )}
        </div>
        <div ref={contentRef} id={contentId} className="mobile-past-timeline__fold-content">
          {searchMatchKind === 'related' && (
            <span className="past-search-related">
              {language === 'zh' ? '主题相近' : 'Related theme'}
            </span>
          )}
          {searchMatch && !preview && (
            <button type="button" className="past-search-match" onClick={revealSearchMatch}>
              {searchMatch.source} · {searchMatch.excerpt}
            </button>
          )}
          {preview ? (
            <div className="mobile-past-timeline__content">
              <p className="past-record__excerpt">
                {preview.truncatedStart && '…'}
                {preview.excerpt.slice(0, preview.matchStart)}
                <mark>
                  {preview.excerpt.slice(
                    preview.matchStart,
                    preview.matchStart + preview.matchLength,
                  )}
                </mark>
                {preview.excerpt.slice(preview.matchStart + preview.matchLength)}
                {preview.truncatedEnd && '…'}
              </p>
            </div>
          ) : (
            <PastEntryBody
              entry={entry}
              variant="mobile"
              language={language}
              expanded={expanded}
              showToggle={false}
            />
          )}
          <PastEntryMedia
            entry={entry}
            variant="mobile"
            language={language}
            focusMaterialId={searchMatch?.target === 'material' ? searchMatch.id : undefined}
          />
        </div>
        <PastSupplements
          draftPassword={draftPassword}
          revealedId={searchMatch?.target === 'supplement' ? searchMatch.id : undefined}
          fullHistory={initialExpanded}
          entry={entry}
          language={language}
          hideTrigger
          openRequest={supplementOpenCount}
          visibilityOnly={visibilityOnly}
          quote={quote}
          onDraftChange={setHasDraft}
          onReturn={(id) => {
            setQuote('');
            if (id) {
              resumeOffset.current = undefined;
              selectedSupplement.current = id;
            }
            setReading(true);
          }}
          onAppend={selectionMode ? undefined : onAppendSupplement}
          onChangeAIVisibility={selectionMode ? undefined : onChangeAIVisibility}
        />
        <PastEntryTags entry={entry} />
      </div>
      {interactive &&
        reading &&
        !extracting &&
        createPortal(
          <SilkModal
            open
            title={detailLabel}
            className="past-reading"
            dismissOnBackdrop
            handleSystemClose
            onClose={closeReading}
          >
            <div className="past-reading__header">
              <time dateTime={dateTime}>
                {dateTime ? formatEntryDateTime(entry.createdAt, language) : dateLabel}
              </time>
              {onChangeAIVisibility && onAppendSupplement && (
                <details className="entry-access-menu">
                  <summary
                    data-initial-focus={!savedPrinciple && returnTo === 'menu' ? true : undefined}
                    aria-label={zh ? '更多操作' : 'More actions'}
                  >
                    ···
                  </summary>
                  <button type="button" onClick={() => editFromReader(true)}>
                    {zh ? '可见范围' : 'Visibility'}
                  </button>
                </details>
              )}
              <button
                type="button"
                data-initial-focus={savedPrinciple || returnTo ? undefined : true}
                aria-label={zh ? '关闭' : 'Close'}
                onClick={closeReading}
              >
                <ChevronLeft
                  className="past-reading__back"
                  size={21}
                  strokeWidth={1.6}
                  aria-hidden="true"
                />
                <X className="past-reading__close" size={17} strokeWidth={1.6} aria-hidden="true" />
              </button>
            </div>
            <div
              ref={readingBody}
              className="past-reading__body"
              role="region"
              aria-label={zh ? '记录内容' : 'Entry content'}
              // This scroll region must be keyboard reachable for long records.
              // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
              tabIndex={0}
            >
              <PastEntryTitle
                entry={entry}
                variant="mobile"
                language={language}
                showTimestamp={false}
              />
              {canExpand && <PastEntryMedia entry={entry} variant="mobile" language={language} />}
              {body && <p className="past-reading__text">{body}</p>}
              {!canExpand && <PastEntryMedia entry={entry} variant="mobile" language={language} />}
              {entry.supplements?.map((item) => (
                <section key={item.id} data-supplement-id={item.id} className="past-supplement">
                  <time dateTime={new Date(item.createdAt).toISOString()}>
                    {formatEntryDateTime(item.createdAt, language)}
                  </time>
                  <p>{item.content}</p>
                </section>
              ))}
              <PastEntryTags entry={entry} />
              {savedPrinciple && (
                <article
                  ref={savedPrincipleRef}
                  data-initial-focus
                  tabIndex={-1}
                  className="past-saved-principle"
                  data-testid="past-saved-principle"
                  aria-label={zh ? '刚保存的原则' : 'Saved principle'}
                >
                  <p className="past-saved-principle__text">{savedPrinciple.text}</p>
                  {onOpenSavedPrinciple && (
                    <button
                      type="button"
                      className="past-saved-principle__open"
                      onClick={() => {
                        setReading(false);
                        onOpenSavedPrinciple(savedPrinciple.id);
                      }}
                    >
                      {zh ? '查看原则' : 'View principle'}
                    </button>
                  )}
                </article>
              )}
            </div>
            <div className="past-reading__actions">
              {canSupplement && (
                <button
                  type="button"
                  aria-haspopup="dialog"
                  data-initial-focus={
                    !savedPrinciple && returnTo === 'supplement' ? true : undefined
                  }
                  title={draftHint}
                  aria-describedby={draftHint ? contentId + '-draft' : undefined}
                  onMouseDown={selectedText ? (event) => event.preventDefault() : undefined}
                  onClick={() => editFromReader(!onAppendSupplement)}
                >
                  {selectedText ? (zh ? '引用补充' : 'Quote & add') : supplementLabel}
                  {draftHint && (
                    <>
                      <span className="past-reading__draft-dot" aria-hidden="true" />
                      <span hidden id={contentId + '-draft'}>
                        {draftHint}
                      </span>
                    </>
                  )}
                </button>
              )}
              {canExtract && (
                <button
                  type="button"
                  data-initial-focus={!savedPrinciple && returnTo === 'extract' ? true : undefined}
                  onClick={() => {
                    setReturnTo('extract');
                    resumeOffset.current = readingBody.current?.scrollTop;
                    onExtract?.();
                  }}
                >
                  {zh ? '提炼原则' : 'Extract principle'}
                </button>
              )}
            </div>
          </SilkModal>,
          document.body,
        )}
    </article>
  );
};
