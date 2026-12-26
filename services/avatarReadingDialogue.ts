import { eventSources, groundedAnswer, type Reading, type readAvatar } from './avatarReadings';
import { calendarMonth, type Original } from './avatarEventEvidence';

// Excluding a source can produce the same rule id backed by different events.
// Preserve the original focus on mismatch so answerReading refuses the stale question.
export function recheckReadingFocus(focus: Reading | undefined, available: Reading[]) {
  if (!focus) return;
  return (
    available.find(
      (r) =>
        r.id === focus.id &&
        r.text === focus.text &&
        r.explanation === focus.explanation &&
        r.sources.length === focus.sources.length &&
        r.sources.every((s, i) => {
          const old = focus.sources[i];
          return (
            s.id === old.id &&
            s.entryId === old.entryId &&
            s.text === old.text &&
            s.recorded === old.recorded &&
            s.occurred === old.occurred &&
            s.title === old.title
          );
        }),
    ) ?? focus
  );
}

export function answerReading(
  query: string,
  model: ReturnType<typeof readAvatar>,
  focus?: Reading,
) {
  const { en, events, docs, claims, differences } = model;
  const say = (text: string, sources: Original[] = []) => groundedAnswer(text, sources, en);
  const unknown = () => say(en ? 'There is not enough evidence to tell.' : '现有记录不足以判断。');
  query = query.replace(/(\d)\s+(?=[年月日号])/g, '$1');
  if (
    focus &&
    /为什么|依据|原文|根据|例外|相反|不适用|反例|怎么得出|怎么知道|哪些|why|evidence|exception|opposite/i.test(
      query,
    )
  ) {
    const current = model.readings.find((r) => r.id === focus.id);
    if (!current || current !== focus) return unknown();
    const quotes = current.sources
      .slice(0, 2)
      .map((s) => '「' + s.text.slice(0, 160) + '」')
      .join('\n');
    const limits = /例外|相反|不适用|反例|exception|opposite/i.test(query);
    if (limits && current.id.startsWith('channels:')) {
      const matching = events.filter((e) => current.sources.includes(e.source));
      const count = (channel: string) =>
        matching.filter((e) => e.channel === channel && e.checked).length /
        matching.filter((e) => e.channel === channel).length;
      const higher = count('消息') > count('当面') ? '消息' : '当面';
      const exceptions = matching.filter((e) => (e.channel === higher) !== e.checked);
      return exceptions.length
        ? say(
            en ? 'These are exceptions in the recorded requests.' : '这些请求中的做法有所不同。',
            eventSources(exceptions),
          )
        : unknown();
    }
    if (limits && current.id.startsWith('calendar:')) {
      const skipped = events.filter(
        (e) => current.sources.includes(e.source) && e.checked === false,
      );
      return skipped.length
        ? say(
            en ? 'You did not check first on these occasions.' : '这些时候，你并没有先查日程。',
            eventSources(skipped),
          )
        : unknown();
    }
    if (limits && current.page === 'library') return unknown();
    return say(current.explanation + '\n' + quotes, current.sources);
  }
  if (en) return;
  if (/^(?:我(?:最)?(?:在意|看重|重视)什么|我的价值观是什么)[？?]?$/.test(query)) {
    const value = claims.find((s) =>
      /^我(?:乐意|在意|看重|重视|珍视|希望自己|最在乎|最在意)/.test(s.text),
    );
    return value ? say('你写过「' + value.text + '」。', [value]) : unknown();
  }
  if (/(?:价值观|价值排序|优先顺序).*(?:变|不同)/.test(query)) {
    const change = model.readings.find((r) => r.page === 'changes' && r.text.includes('优先考虑'));
    return change ? say(change.text, change.sources) : unknown();
  }
  const month = query.match(/(?:(\d{4})年)?(\d{1,2})月(?:(\d{1,2})[日号])?/);
  const channel = /当面/.test(query) ? '当面' : /消息|微信/.test(query) ? '消息' : undefined;
  const heading = query.match(/^《([^》]+)》/)?.[1];
  const matchesTitle = docs
    .filter(
      (s) => s.title && query.startsWith(s.title) && /^[，,\s]/.test(query.slice(s.title.length)),
    )
    .sort((a, b) => b.title.length - a.title.length);
  // A request about a specific document must never fall back to an unrelated example.
  const title =
    heading ??
    matchesTitle[0]?.title ??
    (!month && /怎么说|原话|拒绝了吗|答复|回复|协商/.test(query)
      ? query.match(/^([^，,\s]{1,60})[，,\s]+我/)?.[1]
      : undefined);
  const named = title ? events.filter((e) => e.source.title === title) : undefined;
  if (named && named.length !== 1) return unknown();
  const rows = events.filter((e) => {
    if (named && named[0] !== e) return false;
    if (channel && e.channel !== channel && e.channel !== '未知') return false;
    if (!month) return true;
    if (!e.source.occurred) return false;
    const d = new Date(e.source.occurred);
    return (
      (!month[1] || +month[1] === d.getFullYear()) &&
      +month[2] === d.getMonth() + 1 &&
      (!month[3] || +month[3] === d.getDate())
    );
  });
  const sources = eventSources(rows);
  const uncertain = rows.some(
    (e) => e.ambiguous || !e.source.occurred || (channel && e.channel === '未知'),
  );
  const count = sources.length + ' 条请求材料';
  if (/拒绝率|拒绝的比例|更常拒绝/.test(query)) {
    return say('无法确定拒绝率是否改变。查日程和拒绝是两件事，需要两期完整、可比的答复。');
  }
  if ((named || month?.[3]) && /怎么说|原话|拒绝|答复|回复|协商/.test(query)) {
    const event = rows[0];
    if (rows.length !== 1 || uncertain || !event.reply || (channel && event.channel !== channel))
      return unknown();
    const date = new Date(event.source.occurred!);
    return say(
      date.getMonth() +
        1 +
        '月' +
        date.getDate() +
        '日，你说「' +
        event.reply +
        '」。' +
        (event.response === 'negotiated'
          ? '这是协商范围，不能算完全拒绝。'
          : event.response === 'declined'
            ? '这是明确拒绝。'
            : ''),
      sources,
    );
  }
  if (
    /拒绝/.test(query) &&
    /过吗|从来|从没|原话|哪次|有没有|反例|很难|说过|上次|拒绝过|拒绝了吗/.test(query)
  ) {
    const refused = rows.find(
      (e) => !e.ambiguous && e.response === 'declined' && (!channel || e.channel === channel),
    );
    const example = refused?.replySource ?? refused?.source;
    if (!example) return unknown();
    return say(
      '你写过「' +
        example.text +
        '」。至少有一次明确拒绝，无法据此推断频率、性格或拒绝时是否感到困难。',
      [example],
    );
  }
  if (
    /(?:请求|邀约).*(?:几次|多少|几条)|(?:几次|多少次|多少条).*(?:请求|邀约)/.test(query) &&
    !/先查|日程/.test(query)
  ) {
    if (!rows.length) return unknown();
    if (uncertain) return say(count + '，无法确定独立请求次数。', sources);
    const breakdown = ['当面', '消息', '未知']
      .map((k) => [k, rows.filter((e) => e.channel === k).length] as const)
      .filter(([, n]) => n)
      .map(([k, n]) => k + ' ' + n + ' 次')
      .join('、');
    return say(count + '，共 ' + rows.length + ' 次请求，' + breakdown + '。', sources);
  }
  if (/相差|两期|两个时期|变化|改变/.test(query) && /当面|先查|日程|请求/.test(query)) {
    const months = [...query.matchAll(/(?:(\d{4})年)?(\d{1,2})月/g)];
    const matches = differences.filter(
      (d) =>
        (!channel || d.id.startsWith('calendar:' + channel)) &&
        months.every((m) =>
          d.sources.some((source) => {
            if (!source.occurred) return false;
            const date = new Date(source.occurred);
            return (!m[1] || +m[1] === date.getFullYear()) && +m[2] === date.getMonth() + 1;
          }),
        ),
    );
    const diff = matches.length === 1 ? matches[0] : undefined;
    if (diff) return say(diff.text + diff.explanation, diff.sources);
    return say('没有可比较的两个时期，无法判断是否发生变化。', sources);
  }
  if (/先查|先看日程|查日程/.test(query) && /几次|多少|比例/.test(query)) {
    if (
      !rows.length ||
      uncertain ||
      rows.some((e) => e.checked === undefined || e.channel === '未知') ||
      (month && new Set(rows.map((e) => calendarMonth(e.source.occurred!))).size > 1)
    )
      return unknown();
    const hits = rows.filter((e) => e.checked);
    return say(
      '在记下的请求里，先查日程的有 ' + hits.length + '/' + rows.length + ' 次。',
      eventSources([...hits, ...rows.filter((e) => !e.checked)]),
    );
  }
}
