import { useMemo, useState } from 'react';
import type { Language } from '../../types';
import { SilkButton } from '../../components/silk/SilkButton';
import { demoSeedData, projectDemoEntries, projectDemoFuture, projectDemoPrinciples, type DemoDirection, type DemoText } from './demoSeedData';
import './demo.css';

type Section = 'past' | 'principles' | 'future' | 'avatar';
type DemoMessage = { role: 'user' | 'avatar'; text: string };
const text = (value: DemoText, language: Language) => value[language === 'en' ? 'en' : 'zh'];
const copy = (language: Language, zh: string, en: string) => language === 'en' ? en : zh;

export function DemoWorkspace({ language, onExit, onStartRecording = onExit }: { language: Language; onExit: () => void; onStartRecording?: () => void }) {
  const [section, setSection] = useState<Section>('past');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [messages, setMessages] = useState<DemoMessage[]>(() => demoSeedData.conversation.map(message => ({ role: message.role, text: text(message.text, language) })));
  const [draft, setDraft] = useState('');
  const [progress, setProgress] = useState<Record<string, string[]>>({});
  const entries = useMemo(() => projectDemoEntries(language === 'en' ? 'en' : 'zh'), [language]);
  const principles = useMemo(() => projectDemoPrinciples(language === 'en' ? 'en' : 'zh'), [language]);
  const future = useMemo(() => projectDemoFuture(language === 'en' ? 'en' : 'zh'), [language]);
  const directions = demoSeedData.directions;
  const visibleEntries = entries.filter(entry => `${entry.title} ${entry.content}`.toLocaleLowerCase().includes(query.toLocaleLowerCase()));
  const selectedDirection = directions.find(item => item.id === selected);
  const submitQuestion = () => {
    const question = draft.trim();
    if (!question) return;
    const answer = copy(language,
      '演示回复：你五月写下“想看清终点才出发”，后来完成了两次试用。结合“先做小一步，再用真实反馈调整”的原则，可以先选一个今天能完成的小动作。两条私密记录没有参与这段回答。',
      'Demo response: In May you wrote that you wanted to see the finish line first; later you completed two trials. Your principle is to take a small step and adjust from real feedback. Pick one small action for today. The two private records were not used.');
    setMessages(previous => [...previous, { role: 'user', text: question }, { role: 'avatar', text: answer }]);
    setDraft('');
  };
  return <div className="demo-workspace" data-testid="demo-workspace">
    <header className="demo-header"><div><strong>VECTOR</strong><span>{copy(language, '演示模式 · 仅本地临时体验', 'Demo · local temporary experience')}</span></div><div className="demo-header__actions"><SilkButton onClick={onStartRecording}>{copy(language, '结束演示，开始记录我自己的第一条', 'Finish demo and record my first entry')}</SilkButton><SilkButton variant="secondary" onClick={onExit}>{copy(language, '退出演示', 'Exit demo')}</SilkButton></div></header>
    <div className="demo-layout"><nav className="demo-nav" aria-label={copy(language, '演示导航', 'Demo navigation')}>
      {(['past','principles','future','avatar'] as const).map(item => <button key={item} type="button" aria-current={section === item ? 'page' : undefined} onClick={() => { setSection(item); setSelected(null); }}>
        {({ past: copy(language,'过去 · 回看','Past · Review'), principles: copy(language,'沉淀 · 原则','Principles'), future: copy(language,'未来 · 设计与反馈','Future · Design & Feedback'), avatar: copy(language,'分身 · 对话','Avatar · Chat') })[item]}
      </button>)}
    </nav><main className="demo-main">
      {section === 'past' && <><p className="demo-eyebrow">PAST / 01</p><h1>{copy(language,'回看，才能看见方向','Look back to see direction')}</h1><p className="demo-muted">{copy(language,'半年里的十四个片段。私密记录仅在此处展示，不进入分身上下文。','Fourteen moments across six months. Private entries stay out of avatar context.')}</p><input className="demo-search" value={query} onChange={event => setQuery(event.target.value)} placeholder={copy(language,'搜索这段旅程','Search this journey')} aria-label={copy(language,'搜索记录','Search entries')} />
      <div className="demo-list">{visibleEntries.map(entry => <article key={entry.id} className="demo-row"><time>{new Date(entry.createdAt).toLocaleDateString(language === 'en' ? 'en-US' : 'zh-CN')}</time><div><h2>{entry.title}</h2><p>{entry.content}</p></div>{entry.aiVisibility === 'private' && <span className="demo-private">{copy(language,'对 AI 隐藏','Hidden from AI')}</span>}</article>)}</div></>}
      {section === 'principles' && <><p className="demo-eyebrow">PAST / 02</p><h1>{copy(language,'沉淀下来的原则','Principles worth keeping')}</h1><div className="demo-list">{principles.map((principle,index) => <article className="demo-principle" key={principle.id}><span>0{index+1}</span><h2>{principle.text}</h2></article>)}</div></>}
      {section === 'future' && <><p className="demo-eyebrow">FUTURE</p><h1>{copy(language,'把方向化成下一步','Turn direction into a next step')}</h1><p className="demo-muted">{copy(language,'设计负责编辑，反馈只记录行动推进。这里的改动仅存于本次演示内存。','Design is for planning; feedback records progress. Changes live only in demo memory.')}</p><div className="demo-future-tabs"><button onClick={() => setSelected(null)} aria-current={!selected ? 'page' : undefined}>{copy(language,'设计','Design')}</button><button onClick={() => setSelected('f01')} aria-current={selected ? 'page' : undefined}>{copy(language,'反馈','Feedback')}</button></div>{!selected ? directions.map(direction => <DirectionCard key={direction.id} direction={direction} language={language} onSelect={() => setSelected(direction.id)} />) : selectedDirection && <section className="demo-direction-detail"><button className="demo-back" onClick={() => setSelected(null)}>← {copy(language,'全部方向','All directions')}</button><h2>{text(selectedDirection.title, language)}</h2><p>{text(selectedDirection.step, language)}</p><h3>{copy(language,'推进记录','Progress')}</h3><div className="demo-list">{progress[selectedDirection.id]?.map((item,index) => <p key={`${index}-${item}`} className="demo-progress">{copy(language,'刚刚 · 推进','Just now · progress')} — {item}</p>)}{selectedDirection.progress.map((item,index) => <p key={index} className="demo-progress"><time>{item.date}</time> · {item.kind === 'advance' ? copy(language,'推进','Progress') : copy(language,'阻力','Obstacle')} — {text(item.text,language)}</p>)}</div><form onSubmit={event => { event.preventDefault(); const input = event.currentTarget.elements.namedItem('progress') as HTMLInputElement; const value = input.value.trim(); if (value) { setProgress(previous => ({...previous,[selectedDirection.id]:[value,...(previous[selectedDirection.id] ?? [])]})); input.value=''; } }}><input name="progress" aria-label={copy(language,'记录推进','Record progress')} placeholder={copy(language,'这一步有什么进展？','What moved forward?')} /><SilkButton type="submit">{copy(language,'记录','Record')}</SilkButton></form></section>}</>}
      {section === 'avatar' && <><p className="demo-eyebrow">AVATAR</p><h1>{copy(language,'让经历参与对话','Let experience join the conversation')}</h1><p className="demo-muted">{copy(language,'预置对话与新回答均为本地演示脚本，不连接模型服务；私密记录不会被引用。','Seeded and new replies are local demo scripts, not live model output. Private entries are never referenced.')}</p><div className="demo-conversation">{messages.map((message,index) => <div className={`demo-message demo-message--${message.role}`} key={index}><small>{message.role === 'user' ? copy(language,'我','Me') : copy(language,'分身 · 演示回复','Avatar · demo response')}</small><p>{message.text}</p></div>)}</div><form className="demo-chat-form" onSubmit={event => {event.preventDefault(); submitQuestion();}}><input value={draft} onChange={event => setDraft(event.target.value)} aria-label={copy(language,'向分身提问','Ask avatar')} placeholder={copy(language,'继续问一个问题…','Ask a follow-up…')} /><SilkButton type="submit">{copy(language,'发送','Send')}</SilkButton></form></>}
    </main></div>
  </div>;
}
function DirectionCard({ direction, language, onSelect }: { direction: DemoDirection; language: Language; onSelect: () => void }) {
  return <button className="demo-direction" onClick={onSelect}><span>{direction.status === 'archived' ? (language === 'en' ? 'Archived' : '已归档') : (language === 'en' ? 'In progress' : '进行中')}</span><h2>{text(direction.title,language)}</h2><p>{text(direction.step,language)}</p><small>{language === 'en' ? 'View progress →' : '查看推进 →'}</small></button>;
}
