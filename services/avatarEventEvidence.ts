import { advanceStatement, evidenceLines, occurredStatement } from './avatarEvidenceTrust';
import type { FutureState } from '../types/future';
import type { DiaryEntry } from '../types';
import { entryEvidenceInRange } from './aiEntryAccess';

export interface Original {
  entryId: string;
  id: string;
  recorded: number;
  occurred?: number;
  title: string;
  text: string;
}
export type RequestEvent = {
  source: Original;
  channel: '当面' | '消息' | '未知';
  autonomous: boolean;
  urgency: '普通' | '紧急' | '未知';
  changedSampling: boolean;
  checked?: boolean;
  reply?: string;
  response?: 'declined' | 'negotiated' | 'accepted';
  ambiguous: boolean;
  supplements: Original[];
  conflict?: boolean;
  checkedConflict?: boolean;
  replySource?: Original;
};

// Dates are local calendar dates. A late, undated note is never a new occurrence.
function occurrence(text: string, recorded: number, now: number, late: boolean) {
  const date = new Date(recorded);
  const m =
    text.match(/(?:(\d{4})[年/-])?(\d{1,2})月(\d{1,2})(?:日|号)?/) ??
    text.match(/(?:^|[，。\s])(\d{4})[/-](\d{1,2})[/-](\d{1,2})(?!\d)/);
  if (m) {
    const year = Number(m[1] || date.getFullYear());
    const d = new Date(year, +m[2] - 1, +m[3]);
    if (
      d.getFullYear() !== year ||
      d.getMonth() !== +m[2] - 1 ||
      d.getDate() !== +m[3] ||
      d.getTime() > Math.min(now, recorded)
    )
      return;
    return d.getTime();
  }
  if (/(?:^|[，。\s])\d{1,2}[-/]\d{1,2}(?:日|号|补记|[，。\s])/.test(text)) return;
  if (/昨天|昨日/.test(text)) date.setDate(date.getDate() - 1);
  else if (late || /补记|上周|以前|之前|那天|上个月|去年|前几天|前天/.test(text)) return;
  return date.getTime();
}

export function originals(
  entries: DiaryEntry[],
  now: number,
  future?: FutureState,
  excluded = new Set<string>(),
) {
  const sources: Original[] = [];
  for (const raw of entries) {
    if (excluded.has(raw.id) || excluded.has('entry:' + raw.id)) continue;
    const entry = entryEvidenceInRange(raw, now);
    if (!entry || entry.aiSourceSessionId) continue;
    for (const { part, index, text, recorded } of evidenceLines(entry)) {
      sources.push({
        entryId: entry.id,
        title: entry.title,
        id: JSON.stringify([entry.id, part, index]),
        text,
        recorded,
        occurred: occurrence(text, recorded, now, !!part),
      });
    }
  }
  // Intent, current steps and obstacles are not events. Do not follow links
  // into a diary or action with independent consent, or count a copy twice.
  const allowed = (id: string) =>
    ![id, 'future:' + id, 'progress:' + id].some((key) => excluded.has(key));
  const addAdvance = (
    owner: string,
    note: { id: string; createdAt: number; content: string; kind: string },
  ) => {
    const text = advanceStatement(note.content);
    if (
      !allowed(owner) ||
      !allowed(note.id) ||
      !text ||
      /[?？]/.test(text) ||
      note.kind !== 'advance' ||
      !Number.isFinite(note.createdAt) ||
      note.createdAt > now
    )
      return;
    sources.push({
      id: JSON.stringify(['advance', owner, note.id]),
      entryId: '',
      title: '推进',
      text,
      recorded: note.createdAt,
      occurred: occurrence(text, note.createdAt, now, false),
    });
  };
  for (const p of future?.progress ?? [])
    if (p.aiVisibility === 'allowed') for (const note of p.notes) addAdvance(p.id, note);
  const granted = new Set(
    future?.directions.filter((d) => d.aiVisibility === 'allowed').map((d) => d.id),
  );
  for (const e of future?.events ?? [])
    if (granted.has(e.directionId) && !e.sourceEntryId && !e.sourceActionId && !e.legacyEvidence)
      addAdvance(e.directionId, e);
  return sources.sort((a, b) => (b.occurred ?? 0) - (a.occurred ?? 0) || a.id.localeCompare(b.id));
}

export function responseOf(text: string) {
  const quotes = [
    ...text.matchAll(
      /(?:^|[，。；,\s])我(?:当场|直接|明确|又|再|随后)?(?:答复|回复|说|回答|回道|回|拒绝道)(?:了)?[：:，,\s]*[“「"]([^”」"]+)[”」"]/g,
    ),
  ];
  const reply = quotes[0]?.[1];
  const accepted =
    /(?:我(?:后来)?|后来|又|还是|最后|最终|改口)(?:直接|又|还是|改主意)?(?:答应|接受|同意|接下?)了/.test(
      text,
    );
  const declined =
    /(?:^|[，。；,\s])我(?:当场|明确|直接|婉言)?(?:拒绝|婉拒)了(?:这(?:次|个))?(?:请求|邀请|邀约|对方)?(?=$|[，。！!；,\s])/.test(
      text,
    );
  if (
    !occurredStatement(text) ||
    quotes.length > 1 ||
    (accepted && (reply || declined)) ||
    /没(?:有)?拒绝|并非拒绝|没有说|改口|只是想说/.test(text)
  )
    return { reply: undefined, response: undefined };
  if (/只能|仅能|最多能|只可以/.test(reply ?? ''))
    return { response: 'negotiated' as const, reply };
  if (
    /^(?:这周|今天|这次|抱歉，?)?我?(?:没法接|不能接|没办法接|无法接受|不接|帮不了|做不到)[了。！!]*$/.test(
      reply ?? '',
    ) ||
    declined
  )
    return { response: 'declined' as const, reply };
  if (accepted) return { response: 'accepted' as const, reply };
  return { reply, response: undefined };
}

function checkedFirst(s: string) {
  if (
    /准备|打算|计划|应该|建议|下次|想先|(?:朋友|同事|对方|他|她)(?:也|已经)?先(?:查|看|核对)/.test(
      s,
    )
  )
    return;
  const no =
    /(?:^|[，。；,\s])我(?:没(?:有)?|未|不)(?:先)?(?:查(?:看)?|看|核对)(?:了)?(?:日程|日历|时间表)|我(?:回复|答复)后才(?:看|查)/.test(
      s,
    );
  const yes =
    /(?:^|[，。；,\s])(?:实际上|其实|但|可是)?我(?:先|(?:答复|回复|回答|答应)前)(?:先)?(?:查(?:看)?|看|核对)(?:了)?(?:日程|日历|时间表)/.test(
      s,
    );
  return no === yes ? undefined : yes;
}
export function requestEvents(sources: Original[]) {
  const events: RequestEvent[] = [];
  const notes: Original[] = [];
  for (const source of sources) {
    const s = source.text;
    if (
      !occurredStatement(s) ||
      /(?:朋友|同事|对方|别人|他|她|小.)(?:当面|也)?(?:收到|接到)请求/.test(s)
    )
      continue;
    if (/同一(?:次|个|件)|这次请求的补充|上面这次|还是那次/.test(s)) {
      notes.push(source);
      continue;
    }
    if (
      !/请求|邀约|邀请我|找我帮忙|请我帮忙|让我帮忙|问我能否/.test(s) ||
      /猜测|也许|可能会|从来|从没|很难|假如|如果|打算|准备下次|明天|下周|计划|我(?:向|发出|提出|想)|(?:^|[，。])我请求/.test(
        s,
      ) ||
      !/我(?:先|在|收|接|回|答|说|当|能|可|有|没|未|查|看|直|拒|婉|自|只能|决定)|找我|请我|问我|让我|邀请我|自主决定|自行决定/.test(
        s,
      )
    )
      continue;
    events.push({
      source,
      channel: /当面|面对面/.test(s) ? '当面' : /消息|微信|短信|私信/.test(s) ? '消息' : '未知',
      autonomous:
        /(?:能|可(?:以)?|由我)?(?:自主|自行|自己)决定|由我决定|有决定权/.test(s) &&
        !/没(?:有)?(?:自主)?决定权|没有自主权|被迫|不得不|无权|不能由我|没有办法|(?:不能|无法|不可)(?:自主|自行|自己)?决定|不由我|必须|没有选择/.test(
          s,
        ),
      urgency: /普通|非紧急|不紧急/.test(s) ? '普通' : /紧急|急事/.test(s) ? '紧急' : '未知',
      changedSampling: /只记|改为记录|记录方式变/.test(s),
      checked: checkedFirst(s),
      ambiguous: /疑似|不确定是否|可能重复|好像是|[两多几\d]次请求/.test(s),
      supplements: [],
      ...responseOf(s),
    });
  }
  for (const note of notes) {
    const parents = events.filter((e) => !!note.entryId && e.source.entryId === note.entryId);
    if (parents.length === 1) {
      const parent = parents[0];
      parent.supplements.push(note);
      const result = responseOf(note.text);
      const checked = checkedFirst(note.text);
      if (checked !== undefined && !parent.checkedConflict) {
        if (parent.checked !== undefined && checked !== parent.checked) {
          parent.checkedConflict = true;
          parent.checked = undefined;
        } else parent.checked = checked;
      }
      if (parent.conflict) continue;
      const withdrawn = /没(?:有)?说(?:过)?|没(?:有)?(?:拒绝|婉拒)|并非拒绝/.test(note.text);
      if (
        withdrawn ||
        (result.response && parent.response && result.response !== parent.response)
      ) {
        parent.conflict = true;
        parent.response = undefined;
        parent.reply = undefined;
        parent.replySource = undefined;
      } else if (result.response && !parent.response)
        Object.assign(parent, result, { replySource: note });
    } else if (/请求|帮忙/.test(note.text)) {
      events.push({
        source: note,
        channel: '未知',
        autonomous: false,
        urgency: '未知',
        changedSampling: false,
        ambiguous: true,
        supplements: [],
      });
    }
  }
  const seen = new Map<string, RequestEvent>();
  for (const event of events) {
    const { occurred, text } = event.source;
    if (!occurred || /另一次|不同的请求|第二次|又一次/.test(text)) continue;
    const key = new Date(occurred).toDateString() + event.channel;
    const previous = seen.get(key);
    if (previous) previous.ambiguous = event.ambiguous = true;
    seen.set(key, event);
  }
  // A note with no unambiguous parent cannot silently disappear from totals.
  return events;
}

export function calendarMonth(time: number) {
  const d = new Date(time);
  return d.getFullYear() * 12 + d.getMonth();
}

export function comparePeriods(early: RequestEvent[], late: RequestEvent[]) {
  if (
    !early.length ||
    !late.length ||
    [...early, ...late].some((e) => e.channel !== early[0].channel) ||
    Math.max(...early.map((e) => e.source.occurred!)) >=
      Math.min(...late.map((e) => e.source.occurred!))
  )
    return;
  return compareSamples(early, late);
}

// Pick periods by volume only, before looking at outcomes. Unknown channels
// cannot supply a denominator, but still veto a selected month.
export function sampleMonths(events: RequestEvent[], channels: RequestEvent['channel'][]) {
  const periods = new Map<number, RequestEvent[]>();
  for (const event of events) {
    if (event.channel !== '未知' && !channels.includes(event.channel)) continue;
    if (!event.source.occurred) return [];
    const month = calendarMonth(event.source.occurred);
    if (!periods.has(month)) periods.set(month, []);
    periods.get(month)!.push(event);
  }
  return [...periods]
    .filter(([, rows]) =>
      channels.every((channel) => rows.filter((r) => r.channel === channel).length >= 3),
    )
    .sort(([a], [b]) => a - b);
}

/** Hold time and urgency steady. Do not mistake a later switch to messaging for a channel effect. */
export function compareChannels(events: RequestEvent[]) {
  const latest = sampleMonths(events, ['当面', '消息']).at(-1);
  if (!latest) return;
  const [month, period] = latest;
  if (period.some((e) => e.urgency === '未知' || e.channel === '未知')) return;
  const direct = period.filter((e) => e.channel === '当面');
  const messages = period.filter((e) => e.channel === '消息');
  const stats = compareSamples(direct, messages);
  if (!stats) return;
  const dates = (rows: RequestEvent[]) => rows.map((e) => e.source.occurred!);
  if (
    Math.min(...dates(direct)) >= Math.max(...dates(messages)) ||
    Math.min(...dates(messages)) >= Math.max(...dates(direct))
  )
    return;
  return { month, direct, messages, ...stats };
}

function compareSamples(early: RequestEvent[], late: RequestEvent[]) {
  const all = [...early, ...late];
  if (
    [early, late].some(
      (rows) =>
        rows.length < 3 ||
        new Set(rows.map((r) => new Date(r.source.occurred!).toDateString())).size < 2,
    ) ||
    all.some(
      (e) =>
        !e.source.occurred ||
        e.ambiguous ||
        !e.autonomous ||
        e.changedSampling ||
        e.checked === undefined ||
        e.channel === '未知' ||
        e.urgency !== early[0].urgency,
    )
  )
    return;
  const a = early.filter((e) => e.checked).length,
    b = late.filter((e) => e.checked).length;
  const n = early.length,
    m = late.length;
  const direction = Math.sign(b * n - a * m);
  if (
    !direction ||
    early.some((e) => Math.sign(b * (n - 1) - (a - Number(e.checked)) * m) !== direction) ||
    late.some((e) => Math.sign((b - Number(e.checked)) * n - a * (m - 1)) !== direction)
  )
    return;
  return { a, b, n, m, points: Math.round((b / m - a / n) * 1000) / 10 };
}
