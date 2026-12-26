import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import {
  absoluteRefusal,
  sustainedActivity,
  underPressure,
  independentCompletion,
} from './avatarCounterexamples';
import type { FutureState } from '../types/future';
import type { DiaryEntry } from '../types';
import type { ChatMessageSourceReference } from '../types/avatarChat';
import { selectAvatarOntologyContext } from './avatarOntologyContext';
import type { AvatarOntologySnapshot } from './avatarOntologyStore';
import {
  calendarMonth,
  compareChannels,
  comparePeriods,
  sampleMonths,
  originals,
  requestEvents,
  type Original,
  type RequestEvent,
} from './avatarEventEvidence';
import { occurredStatement, personalStatement } from './avatarEvidenceTrust';
import { selfMemoryVoice } from './avatarMemoryVoice';

export type ReadingPage = 'library' | 'insights' | 'changes';
export interface Reading {
  id: string;
  page: ReadingPage;
  text: string;
  explanation: string;
  sources: Original[];
  feedbackKey?: string;
  rank: number;
  occurred: number;
}
const eventSources = (events: RequestEvent[]) =>
  events.flatMap((e) => [e.source, ...e.supplements]);
const monthName = (month: number, en: boolean) =>
  en
    ? new Date(Math.floor(month / 12), month % 12, 1).toLocaleDateString('en', {
        year: 'numeric',
        month: 'short',
      })
    : Math.floor(month / 12) + '年' + ((month % 12) + 1) + '月';
// A change in emphasis alone does not establish a different belief.
const beliefTopic = (s: string) => s.trim().replace(/(?:最|更)(?=重要$)/, '');
const compact = (s: string) => s.replace(/[\s，。！？,!.]/g, '').replace(/^(?:你|我|用户)/, '');
// Feedback belongs to the inference and its evidence, independent of locale,
// display order and metadata edits. Never persist the text in feedback.
function insightKey(id: string, sources: Original[]) {
  const evidence = sources.map((s) => JSON.stringify([s.entryId || s.id, s.text])).sort();
  return 'v1:' + bytesToHex(sha256(new TextEncoder().encode(JSON.stringify([id, evidence]))));
}

export function readAvatar(
  entries: DiaryEntry[],
  graph: AvatarOntologySnapshot,
  token: string,
  en = false,
  now = Date.now(),
  future?: FutureState,
  excluded = new Set<string>(),
) {
  const docs = originals(entries, now, future, excluded);
  const t = (zh: string, english: string) => (en ? english : zh);
  const readings: Reading[] = [];
  const hiddenFeedback = new Set<string>();
  const confirmed = selectAvatarOntologyContext(graph, entries, token, now).filter(
    ({ object, evidence }) =>
      !excluded.has(object.id) &&
      !excluded.has('memory:' + object.id) &&
      !evidence.some((e) => excluded.has(e.toId) || excluded.has('entry:' + e.toId)),
  );
  const found = new Set<string>();
  for (const { object, evidence } of confirmed.sort((a, b) =>
    b.object.updatedAt.localeCompare(a.object.updatedAt),
  )) {
    const text = selfMemoryVoice(object.statement);
    if (found.has(compact(text))) continue;
    found.add(compact(text));
    const sources = evidence.map((edge) => ({
      entryId: edge.sourceKind === 'chat_user_message' ? '' : edge.toId,
      id: edge.id,
      recorded: Date.parse(edge.sourceOccurredAt),
      occurred: Date.parse(edge.sourceOccurredAt),
      title: entries.find((e) => e.id === edge.toId)?.title ?? '',
      text: edge.verbatimQuote,
    }));
    readings.push({
      id: object.id,
      page: 'library',
      text: object.validity.mode === 'staged' ? t('这一阶段，', 'At this stage, ') + text : text,
      sources,
      explanation: t('这条认识来自你确认过的内容。', 'You confirmed this observation.'),
      rank: 0,
      occurred: Date.parse(object.updatedAt),
    });
  }
  const personal = docs.filter((s) => occurredStatement(s.text));
  const claims = docs
    .concat(readings.flatMap((r) => r.sources.filter((s) => !s.entryId)))
    .filter((s) => personalStatement(s.text));
  const events = requestEvents(docs);
  const refusals = new Set(
    events
      .filter((e) => !e.ambiguous && e.response === 'declined')
      .map((e) => e.replySource ?? e.source),
  );
  const add = (
    id: string,
    page: ReadingPage,
    text: string,
    explanation: string,
    sources: Original[],
    rank = 0,
  ) => {
    const feedbackKey = page === 'insights' ? insightKey(id, sources) : undefined;
    if (!sources.length || found.has(compact(text))) return;
    if (feedbackKey) {
      // Legacy feedback stored only the rule id. Keep it reversible without
      // silently guessing which historical evidence the person rejected.
      const hidden = graph.dismissedInsights?.find((key) => key === feedbackKey || key === id);
      if (hidden) {
        hiddenFeedback.add(hidden);
        return;
      }
    }
    found.add(compact(text));
    readings.push({
      id,
      page,
      text,
      explanation,
      sources,
      feedbackKey,
      rank,
      occurred: Math.max(...sources.map((s) => s.occurred ?? s.recorded)),
    });
  };
  const corrections = [
    {
      id: 'decline',
      claim: absoluteRefusal,
      example: (s: Original) => refusals.has(s),
      text: t('你也有过明确拒绝请求的时候。', 'You have turned down a request before.'),
    },
    {
      id: 'persist',
      claim: /^我(?:(?:做)?什么都坚持不下来|从来没(?:有)?坚持过(?:任何事)?)。?$/,
      example: (s: Original) => sustainedActivity(s.text),
      text: t('你也有过持续做一件事的经历。', 'You have kept up a practice before.'),
    },
    {
      id: 'start',
      claim: /^我(?:总(?:是)?要|非得)准备好(?:了)?才(?:能|会)(?:开始|动手)。?$/,
      example: (s: Original) =>
        /^我(?:也|曾经|曾)?(?:是)?(?:一?边做一?边学|一?边学一?边做)(?=$|[，。,！!\s])/.test(s.text),
      text: t('你也曾一边做，一边学。', 'You have also learned by doing.'),
    },
    {
      id: 'pressure',
      claim: /^我一有压力就什么都做不了。?$/,
      example: (s: Original) => underPressure(s.text),
      text: t('有压力的时候，你也完成过任务。', 'You have completed a task under pressure.'),
    },
    {
      id: 'solo',
      claim:
        /^(?:我从来没(?:有)?独立完成过(?:任何)?任务。?|I never (?:finish|complete) anything (?:on my own|by myself|independently)[.!]?)$/i,
      example: (s: Original) => independentCompletion(s.text),
      text: t('你曾独立完成过任务。', 'You have finished a task on your own.'),
    },
  ];
  for (const rule of corrections) {
    const claim = claims.find((s) => rule.claim.test(s.text));
    const example = personal.find((s) => s.id !== claim?.id && rule.example(s));
    if (claim && example)
      add(
        rule.id,
        'insights',
        rule.text,
        t(
          '这次经历是一个例外。它无法说明频率，也不能定义你的性格。',
          'This exception does not establish a frequency or a trait.',
        ),
        [example, claim],
      );
  }
  for (const s of personal) {
    const change = s.text.match(
      /(?:^|[，。\s])我(?:已经)?(?:换了工作|(?:搬到了|搬去了)(?:新(?:住处|居所|家|房子|公寓|宿舍)\d*|[\u4e00-\u9fff]{2,12}(?:市|县|镇|村|小区|公寓)|北京|上海|广州|深圳|杭州|成都)|从[^，。]{1,24}转岗到[^，。！？]{1,28}|开始担任[^，。！？]{1,28})(?=[，。！]|$)/,
    );
    const explicit = s.text.match(
      /^我以前(?:认为|以为|优先考虑)([^，,。]+)[，,]现在我(?:认为|意识到|优先考虑)([^，,。]+)。?$/,
    );
    if (explicit && beliefTopic(explicit[1]) === beliefTopic(explicit[2])) continue;
    if ((change && s.occurred) || explicit) {
      const sentence = (explicit?.[0] ?? change![0]).replace(/^[，。\s]|。$/g, '');
      if (
        /优先考虑/.test(sentence) &&
        !confirmed.some((c) =>
          c.evidence.some((e) => e.toId === s.entryId && e.verbatimQuote.includes(sentence)),
        )
      )
        continue;
      add(
        'transition:' + s.id,
        'changes',
        explicit
          ? t('你当时写下「' + sentence + '」。', 'You wrote “' + sentence + '”.')
          : monthName(calendarMonth(s.occurred!), en) + ' · ' + sentence,
        t('这是你当时明确写下的变化。', 'You described this transition directly.'),
        [s],
      );
    }
  }
  const differences: Reading[] = [];
  for (const channel of ['当面', '消息'] as const) {
    const months = sampleMonths(events, [channel]);
    if (months.length < 2) continue;
    // Never fall back to a more flattering pair if these samples fail validation.
    const [[first, early], [last, late]] = months.slice(-2);
    const stats = comparePeriods(early, late);
    if (!stats) continue;
    const { a, n, b, m, points } = stats;
    const left = monthName(first, en),
      right = monthName(last, en);
    const name = channel === '当面' ? 'in-person requests' : 'requests by message';
    const text = t(
      '在记下的' +
        channel +
        '请求里，答复前先查日程的次数从' +
        left +
        '的 ' +
        a +
        '/' +
        n +
        ' 变为' +
        right +
        '的 ' +
        b +
        '/' +
        m +
        '。',
      'Before answering ' +
        name +
        ', you checked your calendar ' +
        a +
        '/' +
        n +
        ' times in ' +
        left +
        ' and ' +
        b +
        '/' +
        m +
        ' in ' +
        right +
        '.',
    );
    const explanation = t(
      '相差 ' +
        Math.abs(points) +
        ' 个百分点，' +
        (points > 0 ? '后期更高' : '后期更低') +
        '。只比较已记录的同类请求，不能推断拒绝率。',
      'A ' +
        Math.abs(points) +
        ' percentage point ' +
        (points > 0 ? 'increase' : 'decrease') +
        ' in these records only. This does not establish a refusal rate.',
    );
    const item = {
      id: 'calendar:' + channel + first + '-' + last,
      page: 'changes' as const,
      text,
      explanation,
      sources: eventSources([...early, ...late]),
      rank: 0,
      occurred: Math.max(...late.map((e) => e.source.occurred!)),
    };
    readings.push(item);
    differences.push(item);
  }
  const contrast = compareChannels(events);
  if (contrast) {
    const { month, direct, messages, a, n, b, m, points } = contrast;
    const period = monthName(month, en);
    add(
      'channels:calendar:' + month,
      'insights',
      t(
        `${period}记下的请求里，${points > 0 ? '收到消息' : '当面交流'}时，你更常先看日程再答复。`,
        `In ${period}, you checked your calendar more often before replying ${points > 0 ? 'by message' : 'in person'} in the recorded requests.`,
      ),
      t(
        `当面 ${a}/${n}，消息 ${b}/${m}。仅凭这些记录还不能确定原因。`,
        `In person ${a}/${n}, by message ${b}/${m}. These records cannot establish why.`,
      ),
      eventSources([direct[0], messages[0], ...direct.slice(1), ...messages.slice(1)]),
      1,
    );
  }
  const strategy = events.filter(
    (e) => !e.ambiguous && e.checked && e.autonomous && e.source.occurred && e.channel === '消息',
  );
  if (
    !contrast &&
    strategy.length >= 3 &&
    new Set(strategy.map((e) => new Date(e.source.occurred!).toDateString())).size >= 2 &&
    !events.some(
      (e) =>
        e.channel === '未知' ||
        (e.channel === '消息' &&
          (!e.checked ||
            e.ambiguous ||
            !e.autonomous ||
            !e.source.occurred ||
            e.changedSampling ||
            e.urgency !== strategy[0].urgency)),
    ) &&
    !differences.some((d) => d.id.startsWith('calendar:消息'))
  ) {
    add(
      'strategy:message',
      'insights',
      t(
        '收到消息时，你有一个可用的做法，先看日程再答复。',
        'With messages, you have checked your calendar before replying.',
      ),
      t(
        '多次记录里都出现了这个做法，效果如何还不能确定。',
        'This recurs in the records. Its effect is unknown.',
      ),
      eventSources(strategy),
      1,
    );
  }
  readings.sort(
    (a, b) =>
      a.rank - b.rank ||
      b.occurred - a.occurred ||
      Number(!!graph.readInsights?.includes(a.feedbackKey ?? a.id)) -
        Number(!!graph.readInsights?.includes(b.feedbackKey ?? b.id)) ||
      a.id.localeCompare(b.id),
  );
  return {
    readings,
    events,
    docs,
    claims,
    differences,
    en,
    undoKey: graph.dismissedInsights?.find((key) => hiddenFeedback.has(key)),
  };
}

export function groundedAnswer(text: string, sources: Original[], en = false) {
  const references: ChatMessageSourceReference[] = sources
    .filter((s) => s.entryId)
    .map((s) => ({
      entryId: s.entryId,
      title: s.title || (en ? 'Original entry' : '原记录'),
      excerpt: s.text.slice(0, 240),
      date: s.occurred ?? s.recorded,
      reason: en ? 'Original evidence' : '原文依据',
    }));
  const advances = sources.filter(
    (s) => !s.entryId && s.title === '推进' && !text.includes(s.text),
  );
  const extra = advances
    .slice(0, 3)
    .map((s) => (en ? 'Progress' : '推进') + ' · ' + s.text.slice(0, 160));
  return { text: [text, ...extra].join('\n'), references };
}
export { eventSources };
