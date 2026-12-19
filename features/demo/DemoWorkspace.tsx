import { useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Search, X } from 'lucide-react';
import { isMobileExperience, subscribeToExperience } from '../../lib/previewMode';
import type { Language } from '../../types';
import { useSelectionTrack } from '../../components/silk/useSelectionTrack';
import { SilkButton } from '../../components/silk/SilkButton';
import {
  demoSeedData,
  projectDemoEntries,
  projectDemoPrinciples,
  type DemoDirection,
  type DemoText,
} from './demoSeedData';
import './demo.css';

const sections = ['past', 'now', 'future', 'avatar'] as const;
type Section = (typeof sections)[number];
type DemoMessage = { role: 'user' | 'avatar'; text: string };
const text = (value: DemoText, language: Language) => value[language === 'en' ? 'en' : 'zh'];
const copy = (language: Language, zh: string, en: string) => (language === 'en' ? en : zh);

export function DemoWorkspace({
  language,
  onExit,
  onStartRecording = onExit,
}: {
  language: Language;
  onExit: () => void;
  onStartRecording?: () => void;
}) {
  const phone = useSyncExternalStore(subscribeToExperience, isMobileExperience);
  const [searching, setSearching] = useState(false);
  const searchButton = useRef<HTMLButtonElement>(null);
  const [section, setCurrentSection] = useState<Section>('past');
  const track = useSelectionTrack<HTMLElement>(phone ? section : '');
  const [direction, setDirection] = useState<'forward' | 'back'>();
  const setSection = (next: Section) => {
    if (next === section) return;
    setDirection(sections.indexOf(next) > sections.indexOf(section) ? 'forward' : 'back');
    setCurrentSection(next);
  };
  const [pastView, setPastView] = useState<'review' | 'principles'>('review');
  const [example, setExample] = useState(() =>
    copy(
      language,
      '今天只做了一页原型，第一次试用就找到了两个问题。',
      'I tried a one-page prototype and found two problems in the first session.',
    ),
  );
  const [trial, setTrial] = useState('');
  const [principleDraft, setPrincipleDraft] = useState('');
  const [extracted, setExtracted] = useState('');
  const [linked, setLinked] = useState('');
  const t = (zh: string, en: string) => copy(language, zh, en);
  const backToTrial = () => {
    setQuery('');
    setSearching(false);
    setSelected(null);
    setSection('past');
    setPastView('review');
  };
  const [query, setQuery] = useState('');
  const [futureView, setFutureView] = useState<'directions' | 'progress'>('directions');
  const [selected, setSelected] = useState<string | null>(null);
  const [messages, setMessages] = useState<DemoMessage[]>(() =>
    demoSeedData.conversation.map((message) => ({
      role: message.role,
      text: text(message.text, language),
    })),
  );
  const [draft, setDraft] = useState('');
  const [progress, setProgress] = useState<Record<string, string[]>>({});
  const entries = useMemo(() => projectDemoEntries(language === 'en' ? 'en' : 'zh'), [language]);
  const principles = useMemo(
    () => projectDemoPrinciples(language === 'en' ? 'en' : 'zh'),
    [language],
  );
  const directions = demoSeedData.directions;
  const visibleEntries = entries.filter((entry) =>
    `${entry.title} ${entry.content}`.toLocaleLowerCase().includes(query.toLocaleLowerCase()),
  );
  const progressView = futureView === 'progress';
  const selectedDirection = directions.find((item) => item.id === selected);
  const submitQuestion = () => {
    const question = draft.trim();
    if (!question) return;
    const answer = copy(
      language,
      '演示回复：你五月写下“想看清终点才出发”，后来完成了两次试用。结合“先做小一步，再用真实反馈调整”的原则，可以先选一个今天能完成的小动作。两条私密记录没有参与这段回答。',
      'Demo response: In May you wrote that you wanted to see the finish line first; later you completed two trials. Your principle is to take a small step and adjust from real feedback. Pick one small action for today. The two private records were not used.',
    );
    setMessages((previous) => [
      ...previous,
      { role: 'user', text: question },
      { role: 'avatar', text: answer },
    ]);
    setDraft('');
  };
  const startLabel = copy(
    language,
    '结束演示，开始记录我自己的第一条',
    'Finish demo and record my first entry',
  );
  const exitLabel = copy(language, '退出演示', 'Exit demo');
  const labels = {
    past: t('过去', 'Past'),
    now: t('现在', 'Now'),
    future: t('未来', 'Future'),
    avatar: t('分身', 'Avatar'),
  };
  const pastTabs = (
    <h1 className="demo-past-tabs">
      <button type="button" aria-pressed={pastView === 'review'} onClick={backToTrial}>
        {t('回看', 'Review')}
      </button>
      <button
        type="button"
        aria-pressed={pastView === 'principles'}
        onClick={() => setPastView('principles')}
      >
        {t('沉淀', 'Principles')}
      </button>
    </h1>
  );
  const closeSearch = () => {
    setQuery('');
    setSearching(false);
    searchButton.current?.focus();
  };
  const showSearch = searching || !!query;
  const search = (
    <input
      className="demo-search"
      type="search"
      autoFocus={phone}
      value={query}
      onChange={(event) => setQuery(event.target.value)}
      onKeyDown={(event) => {
        if (phone && event.key === 'Escape' && !event.nativeEvent.isComposing) {
          event.preventDefault();
          closeSearch();
        }
      }}
      placeholder={copy(language, '搜索这段旅程', 'Search this journey')}
      aria-label={copy(language, '搜索记录', 'Search entries')}
    />
  );
  return (
    <div
      className={phone ? 'demo-workspace demo-workspace--phone' : 'demo-workspace'}
      data-testid="demo-workspace"
    >
      <header className="demo-header">
        <div>
          <strong>VECTOR</strong>
          <span>
            {phone
              ? copy(language, '本地演示', 'Local demo')
              : copy(language, '演示模式 · 仅本地临时体验', 'Demo · local temporary experience')}
          </span>
        </div>
        <div className="demo-header__actions">
          <SilkButton
            variant={phone ? 'ghost' : 'primary'}
            aria-description={phone ? startLabel : undefined}
            onClick={onStartRecording}
          >
            {phone ? copy(language, '开始记录', 'Start writing') : startLabel}
          </SilkButton>
          <SilkButton
            variant={phone ? 'ghost' : 'secondary'}
            aria-label={exitLabel}
            onClick={onExit}
          >
            {phone ? <X size={18} aria-hidden="true" /> : exitLabel}
          </SilkButton>
        </div>
      </header>
      <div className="demo-layout">
        <nav
          ref={track}
          className="demo-nav"
          aria-label={copy(language, '演示导航', 'Demo navigation')}
        >
          {sections.map((item) => (
            <button
              key={item}
              type="button"
              aria-current={section === item ? 'page' : undefined}
              onClick={() => {
                setSection(item);
                setSelected(null);
              }}
            >
              {labels[item]}
            </button>
          ))}
        </nav>
        <main
          data-transition-direction={phone ? direction : undefined}
          className="demo-main"
          key={section + pastView}
        >
          {section === 'now' && (
            <form
              className="demo-write"
              onSubmit={(e) => {
                e.preventDefault();
                if (!example.trim()) return;
                setTrial(example.trim());
                setExtracted('');
                setLinked('');
                setPrincipleDraft('');
                backToTrial();
              }}
            >
              <h1>{t('写下此刻', 'Write now')}</h1>
              <textarea
                aria-label={t('此刻发生了什么？', 'What happened?')}
                value={example}
                onChange={(e) => setExample(e.target.value)}
                maxLength={800}
              />
              <p>{t('仅用于演示，退出后清除。', 'Demo only. Cleared on exit.')}</p>
              <SilkButton type="submit" disabled={!example.trim()}>
                {t('保存到过去', 'Save to Past')}
              </SilkButton>
            </form>
          )}
          {section === 'past' && pastView === 'review' && (
            <>
              {phone ? (
                <div className="demo-review-heading">
                  {showSearch ? search : pastTabs}
                  <button
                    type="button"
                    ref={searchButton}
                    aria-label={
                      showSearch
                        ? copy(language, '取消搜索', 'Cancel search')
                        : copy(language, '搜索记录', 'Search entries')
                    }
                    aria-expanded={showSearch}
                    onClick={() => (showSearch ? closeSearch() : setSearching(true))}
                  >
                    {showSearch ? (
                      copy(language, '取消', 'Cancel')
                    ) : (
                      <Search size={18} aria-hidden="true" />
                    )}
                  </button>
                </div>
              ) : (
                <>
                  {pastTabs}
                  {search}
                </>
              )}
              <div className="demo-list">
                {trial && trial.toLocaleLowerCase().includes(query.toLocaleLowerCase()) && (
                  <article className="demo-row">
                    <time>{t('刚刚', 'Just now')}</time>
                    <div>
                      <h2>{t('试用记录', 'Trial entry')}</h2>
                      <p>{trial}</p>
                      <button
                        type="button"
                        className="demo-inline"
                        onClick={() => {
                          setPrincipleDraft(
                            extracted ||
                              t(
                                '先做小范围试用，再决定下一步。',
                                'Try a small test before deciding what comes next.',
                              ),
                          );
                          closeSearch();
                          setPastView('principles');
                        }}
                      >
                        {t('提炼原则', 'Extract principle')}
                      </button>
                    </div>
                  </article>
                )}
                {visibleEntries.length === 0 &&
                  (!trial || !trial.toLocaleLowerCase().includes(query.toLocaleLowerCase())) && (
                    <p role="status">{copy(language, '没有找到相关记录', 'No entries found')}</p>
                  )}
                {visibleEntries.map((entry) => (
                  <article key={entry.id} className="demo-row">
                    <time dateTime={new Date(entry.createdAt).toISOString()}>
                      {new Date(entry.createdAt).toLocaleDateString(
                        language === 'en' ? 'en-US' : 'zh-CN',
                        phone ? { month: 'short', day: 'numeric' } : undefined,
                      )}
                    </time>
                    <div>
                      <h2>{entry.title}</h2>
                      <p>{entry.content}</p>
                    </div>
                    {entry.aiVisibility === 'private' && (
                      <span className="demo-private">
                        {copy(language, '对 AI 隐藏', 'Hidden from AI')}
                      </span>
                    )}
                  </article>
                ))}
              </div>
            </>
          )}
          {section === 'past' && pastView === 'principles' && (
            <>
              {pastTabs}
              {trial && !extracted && (
                <form
                  className="demo-write"
                  onSubmit={(e) => {
                    e.preventDefault();
                    setExtracted(principleDraft.trim());
                  }}
                >
                  <label>
                    {t('写原则', 'Write a principle')}
                    <textarea
                      aria-label={t('写原则', 'Write a principle')}
                      value={principleDraft}
                      maxLength={120}
                      onChange={(e) => setPrincipleDraft(e.target.value)}
                    />
                  </label>
                  <p>
                    {t('原记录', 'Original entry')} · {trial}
                  </p>
                  <SilkButton type="submit" disabled={!principleDraft.trim()}>
                    {t('保存', 'Save')}
                  </SilkButton>
                </form>
              )}
              {extracted && (
                <article className="demo-extracted">
                  <h2>{extracted}</h2>
                  <button
                    type="button"
                    className="demo-inline"
                    onClick={() => {
                      setLinked(extracted);
                      setSelected(directions[0].id);
                      setFutureView('progress');
                      setSection('future');
                    }}
                  >
                    {t('带到未来', 'Bring to Future')}
                  </button>
                </article>
              )}
              <div className="demo-list">
                {principles.map((principle, index) => (
                  <article className="demo-principle" key={principle.id}>
                    <span>0{index + 1}</span>
                    <h2>{principle.text}</h2>
                  </article>
                ))}
              </div>
            </>
          )}
          {section === 'future' && (
            <>
              <h1 className="sr-only">{labels.future}</h1>
              <div className="demo-future-tabs">
                {(['directions', 'progress'] as const).map((view) => (
                  <button
                    key={view}
                    type="button"
                    onClick={() => {
                      setSelected(null);
                      setFutureView(view);
                    }}
                    aria-current={futureView === view ? 'page' : undefined}
                  >
                    {view === 'directions'
                      ? copy(language, '定向', 'Directions')
                      : copy(language, '推进', 'Progress')}
                  </button>
                ))}
              </div>
              {!selectedDirection ? (
                directions.map((direction) => (
                  <DirectionCard
                    key={direction.id}
                    direction={direction}
                    language={language}
                    progressView={progressView}
                    update={progress[direction.id]?.[0]}
                    onSelect={() => setSelected(direction.id)}
                  />
                ))
              ) : (
                <section className="demo-direction-detail">
                  <button
                    autoFocus
                    type="button"
                    className="demo-back"
                    onClick={() => {
                      setSelected(null);
                      requestAnimationFrame(() =>
                        document.getElementById(`demo-${selectedDirection.id}`)?.focus(),
                      );
                    }}
                  >
                    ←{' '}
                    {progressView
                      ? copy(language, '全部推进', 'All progress')
                      : copy(language, '全部定向', 'All directions')}
                  </button>
                  <h2>
                    {text(
                      progressView ? selectedDirection.step : selectedDirection.title,
                      language,
                    )}
                  </h2>
                  {!progressView ? (
                    <button
                      type="button"
                      className="demo-inline"
                      onClick={() => setFutureView('progress')}
                    >
                      {t('查看推进', 'View progress')} · {text(selectedDirection.step, language)}
                    </button>
                  ) : (
                    <>
                      {linked && selectedDirection.id === directions[0].id && (
                        <>
                          <p>
                            {t('关联原则', 'Linked principle')} · {linked}
                          </p>
                          <button type="button" className="demo-inline" onClick={backToTrial}>
                            {t('回看原记录', 'View original entry')}
                          </button>
                        </>
                      )}
                      <form
                        onSubmit={(event) => {
                          event.preventDefault();
                          const input = event.currentTarget.elements.namedItem(
                            'progress',
                          ) as HTMLInputElement;
                          const value = input.value.trim();
                          if (value) {
                            setProgress((previous) => ({
                              ...previous,
                              [selectedDirection.id]: [
                                value,
                                ...(previous[selectedDirection.id] ?? []),
                              ],
                            }));
                            input.value = '';
                          }
                        }}
                      >
                        <input
                          name="progress"
                          aria-label={copy(language, '记录推进', 'Record progress')}
                          placeholder={copy(language, '这一步有什么进展？', 'What moved forward?')}
                        />
                        <SilkButton type="submit">{copy(language, '记录', 'Record')}</SilkButton>
                      </form>
                      <h3>{copy(language, '推进记录', 'Progress')}</h3>
                      <div className="demo-list" aria-live="polite">
                        {progress[selectedDirection.id]?.map((item, index) => (
                          <p key={`${index}-${item}`} className="demo-progress">
                            <time>{copy(language, '刚刚', 'Just now')}</time> · {item}
                          </p>
                        ))}
                        {selectedDirection.progress.map((item, index) => (
                          <p key={index} className="demo-progress">
                            <time>{item.date}</time> · {text(item.text, language)}
                          </p>
                        ))}
                      </div>
                    </>
                  )}
                </section>
              )}
            </>
          )}
          {section === 'avatar' && (
            <>
              <p className="demo-eyebrow">AVATAR</p>
              <h1>{copy(language, '让经历参与对话', 'Let experience join the conversation')}</h1>
              <p className="demo-muted">
                {phone
                  ? copy(
                      language,
                      '本地模拟回复，不引用私密记录。',
                      'Local demo replies exclude private entries.',
                    )
                  : copy(
                      language,
                      '预置对话与新回答均为本地演示脚本，不连接模型服务；私密记录不会被引用。',
                      'Seeded and new replies are local demo scripts, not live model output. Private entries are never referenced.',
                    )}
              </p>
              <div className="demo-conversation">
                {messages.map((message, index) => (
                  <div className={`demo-message demo-message--${message.role}`} key={index}>
                    <small>
                      {message.role === 'user'
                        ? copy(language, '我', 'Me')
                        : copy(language, '分身 · 演示回复', 'Avatar · demo response')}
                    </small>
                    <p>{message.text}</p>
                  </div>
                ))}
              </div>
              <form
                className="demo-chat-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  submitQuestion();
                }}
              >
                <input
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  aria-label={copy(language, '向分身提问', 'Ask avatar')}
                  placeholder={copy(language, '继续问一个问题…', 'Ask a follow-up…')}
                />
                <SilkButton type="submit">{copy(language, '发送', 'Send')}</SilkButton>
              </form>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
function DirectionCard({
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
