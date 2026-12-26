import type { DiaryEntry } from '../types';

export interface AvatarTimeRange {
  start: number;
  end: number;
  label: string;
}

export interface AvatarQueryPlan {
  range?: AvatarTimeRange;
  kind: 'count_entries' | 'period_recall' | 'general_recall';
}

const CHINESE_DIGITS: Record<string, number> = {
  零: 0,
  一: 1,
  二: 2,
  两: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
};

const parseCountToken = (raw: string): number | null => {
  const trimmed = raw.trim();
  if (/^\d{1,3}$/.test(trimmed)) return Number(trimmed);
  if (trimmed === '十') return 10;
  if (trimmed.length === 1 && trimmed in CHINESE_DIGITS) return CHINESE_DIGITS[trimmed];
  const tenMatch = trimmed.match(/^([一二两三四五六七八九])?十([一二三四五六七八九])?$/);
  if (tenMatch) {
    const tens = tenMatch[1] ? CHINESE_DIGITS[tenMatch[1]] : 1;
    const ones = tenMatch[2] ? CHINESE_DIGITS[tenMatch[2]] : 0;
    return tens * 10 + ones;
  }
  return null;
};

const COUNT_TOKEN_SOURCE =
  '(?:\\d{1,3}|[一二两三四五六七八九]?十[一二三四五六七八九]?|[一二两三四五六七八九])';

const localDay = (year: number, month: number, day = 1) => new Date(year, month, day).getTime();
const localYear = (date: Date) => date.getFullYear();
const localDayStart = (date: Date) => localDay(date.getFullYear(), date.getMonth(), date.getDate());

const monthRange = (year: number, monthIndex: number, label: string): AvatarTimeRange => ({
  start: localDay(year, monthIndex),
  end: localDay(year, monthIndex + 1),
  label,
});

const formatLocalDate = (time: number) => {
  const date = new Date(time);
  return `${date.getFullYear()} 年 ${date.getMonth() + 1} 月 ${date.getDate()} 日`;
};

/** Weeks are calendar weeks in the user's current locale, starting on Monday. */
const weekRange = (now: number, offsetWeeks: number): AvatarTimeRange => {
  const today = new Date(now);
  const weekdayFromMonday = (today.getDay() + 6) % 7;
  const start = localDayStart(today) - (weekdayFromMonday + offsetWeeks * 7) * 86400000;
  const end = start + 7 * 86400000;
  return {
    start,
    end,
    label: `${offsetWeeks === 0 ? '本周' : '上周'}（${formatLocalDate(start)}至${formatLocalDate(end - 1)}）`,
  };
};

/** A deliberately small, explicit Chinese date grammar for locally verifiable queries. */
export const parseAvatarTimeRange = (
  question: string,
  now = Date.now(),
): AvatarTimeRange | undefined => {
  const date = new Date(now);
  const relativeDay = question.match(/^(?:请问)?我?(今天|昨天|前天)/)?.[1];
  if (relativeDay) {
    const offset = relativeDay === '今天' ? 0 : relativeDay === '昨天' ? 1 : 2;
    const day = date.getDate() - offset;
    return {
      start: localDay(date.getFullYear(), date.getMonth(), day),
      end: localDay(date.getFullYear(), date.getMonth(), day + 1),
      label: relativeDay,
    };
  }
  const year = localYear(date);
  // A comparison must include both periods instead of silently choosing one.
  if (/今年/.test(question) && /去年/.test(question))
    return {
      start: localDay(year - 1, 0),
      end: localDay(year + 1, 0),
      label: `${year - 1} 年至${year} 年`,
    };
  const yearSpan = question.match(/(\d{4})\s*年\s*(?:至|到|-|和|与|、)\s*(\d{4})\s*年/);
  if (yearSpan) {
    const first = Math.min(Number(yearSpan[1]), Number(yearSpan[2]));
    const last = Math.max(Number(yearSpan[1]), Number(yearSpan[2]));
    return {
      start: localDay(first, 0),
      end: localDay(last + 1, 0),
      label: `${first} 年至${last} 年`,
    };
  }
  if (/今年/.test(question))
    return { start: localDay(year, 0), end: localDay(year + 1, 0), label: `${year} 年` };
  if (/去年/.test(question))
    return { start: localDay(year - 1, 0), end: localDay(year, 0), label: `${year - 1} 年` };
  if (/本周|这周|这个星期/.test(question)) return weekRange(now, 0);
  if (/上周|上星期/.test(question)) return weekRange(now, 1);
  if (/本月|这个月/.test(question))
    return monthRange(year, date.getMonth(), `${year} 年 ${date.getMonth() + 1} 月`);
  if (/上月|上个月/.test(question))
    return monthRange(
      year,
      date.getMonth() - 1,
      `${date.getMonth() === 0 ? year - 1 : year} 年 ${date.getMonth() === 0 ? 12 : date.getMonth()} 月`,
    );
  const span = question.match(/(\d{4})年(\d{1,2})月(?:至|到|-)(\d{1,2})月/);
  if (span) {
    const [, y, first, last] = span;
    const startMonth = Number(first) - 1;
    const endMonth = Number(last);
    if (startMonth >= 0 && startMonth < 12 && endMonth > startMonth && endMonth <= 12)
      return {
        start: localDay(Number(y), startMonth),
        end: localDay(Number(y), endMonth),
        label: `${y} 年 ${first} 月至${last} 月`,
      };
  }
  const day = question.match(/(\d{4})年(\d{1,2})月(\d{1,2})日/);
  if (day) {
    const [, y, m, d] = day;
    const start = localDay(Number(y), Number(m) - 1, Number(d));
    const parsed = new Date(start);
    if (
      parsed.getFullYear() === Number(y) &&
      parsed.getMonth() === Number(m) - 1 &&
      parsed.getDate() === Number(d)
    )
      return {
        start,
        end: localDay(Number(y), Number(m) - 1, Number(d) + 1),
        label: `${y} 年 ${m} 月 ${d} 日`,
      };
  }
  const month = question.match(/(\d{4})年(\d{1,2})月/);
  if (month && Number(month[2]) >= 1 && Number(month[2]) <= 12)
    return monthRange(Number(month[1]), Number(month[2]) - 1, `${month[1]} 年 ${month[2]} 月`);
  const explicitYear = question.match(/(?<!\d)(\d{4})\s*年(?!\s*\d{1,2}\s*月)/);
  if (explicitYear) {
    const y = Number(explicitYear[1]);
    return { start: localDay(y, 0), end: localDay(y + 1, 0), label: `${y} 年` };
  }
  // Ranges are half-open. Include the current millisecond in rolling windows.
  const rollingEnd = now + 1;
  if (/(?:过去|最近|近)\s*半年/.test(question)) {
    return {
      start: localDay(year, date.getMonth() - 6, date.getDate()),
      end: rollingEnd,
      label: '过去 6 个月',
    };
  }
  const years = question.match(new RegExp(`(?:过去|最近|近)\\s*(${COUNT_TOKEN_SOURCE})\\s*年`));
  if (years) {
    const count = parseCountToken(years[1]);
    if (count && count > 0 && count <= 20) {
      return {
        start: localDay(year - count, date.getMonth(), date.getDate()),
        end: rollingEnd,
        label: `过去 ${count} 年`,
      };
    }
  }
  const months = question.match(new RegExp(`(?:过去|最近|近)\\s*(${COUNT_TOKEN_SOURCE})\\s*个?月`));
  if (months) {
    const count = parseCountToken(months[1]);
    if (count && count > 0 && count <= 120) {
      return {
        start: localDay(year, date.getMonth() - count, date.getDate()),
        end: rollingEnd,
        label: `过去 ${count} 个月`,
      };
    }
  }
  const weeks = question.match(
    new RegExp(`(?:过去|最近|近)\\s*(${COUNT_TOKEN_SOURCE})\\s*(?:个?星期|周)`),
  );
  if (weeks) {
    const count = parseCountToken(weeks[1]);
    if (count && count > 0 && count <= 104) {
      return { start: now - count * 7 * 86400000, end: rollingEnd, label: `过去 ${count} 周` };
    }
  }
  const days = question.match(new RegExp(`(?:过去|最近|近)\\s*(${COUNT_TOKEN_SOURCE})\\s*天`));
  if (days) {
    const count = parseCountToken(days[1]);
    if (count && count > 0 && count <= 999) {
      return { start: now - count * 86400000, end: rollingEnd, label: `过去 ${count} 天` };
    }
  }
  return undefined;
};

export { canAIReadEntry as isAccessibleDiaryEntry } from './aiPrivacy';
import { canAIReadEntry as isAccessibleDiaryEntry } from './aiPrivacy';

const isCountOnlyQuestion = (question: string) =>
  /(多少|几)(篇|条|个)?(日记|记录)|写了(多少|几)(篇|条)?(日记|记录)|(?:日记|记录).*(多少|几)(篇|条|个)?/.test(
    question,
  ) && !/(为什么|为何|怎么|建议|分析|总结)/.test(question);

export const parseAvatarQueryPlan = (question: string, now = Date.now()): AvatarQueryPlan => {
  const range = parseAvatarTimeRange(question, now);
  if (isCountOnlyQuestion(question)) return { kind: 'count_entries', range };
  return range ? { kind: 'period_recall', range } : { kind: 'general_recall' };
};

export const buildDeterministicEntryCountReply = (
  question: string,
  entries: DiaryEntry[],
  now = Date.now(),
): string | null => {
  const plan = parseAvatarQueryPlan(question, now);
  if (plan.kind !== 'count_entries') return null;
  const count = entries.filter(
    (entry) =>
      isAccessibleDiaryEntry(entry, now) &&
      (!plan.range || (entry.createdAt >= plan.range.start && entry.createdAt < plan.range.end)),
  ).length;
  const label = plan.range?.label ?? '目前';
  return `在${label}，你留下了 ${count} 条可访问记录。这个数字不包含未授权、示例、锁定、加密或尚未解锁的记录，也不代表未记录的生活。`;
};
