/**
 * This week — pure derivation from repository results to what the lower half of
 * Home renders. No queries here; see useStatistics.ts for those.
 *
 * Data-integrity rules applied throughout:
 *  - the bars stand on a ZERO baseline across the full 0-100 index, so a
 *    6-point move looks like a 6-point move;
 *  - a day with no score is a gap, never a zero bar — those mean completely
 *    different things, and so is a day that has not happened yet;
 *  - averages and comparisons use settled days only. A settling score is held
 *    near 50 and released a little each day, so it climbs on identical
 *    behaviour; averaging it in would be reporting the formula;
 *  - nothing here says why a number moved.
 */
import type {
  FocusDurationTotal,
  FocusScoreRecord,
  JournalTriggerSummary,
  LocalDate,
  RoutineBlock,
  RoutineCompletion,
} from '../../data/models';
import {
  addLocalDays,
  enumerateLocalDates,
  localDateFromMs,
  localDateWeekday,
} from '../../data/time/localDay';
import { isSettling } from '../../scoring/settling';
import { daysBehind } from '../../utils/calibration';
import { formatDurationMs } from '../../utils/formatDuration';

export const RANGE_OPTIONS = [
  { days: 7, title: 'This week', short: 'Week', before: 'last week' },
  {
    days: 30,
    title: 'Last 30 days',
    short: '30',
    before: 'the 30 days before',
  },
  {
    days: 90,
    title: 'Last 90 days',
    short: '90',
    before: 'the 90 days before',
  },
] as const;

export type StatsRangeDays = (typeof RANGE_OPTIONS)[number]['days'];
export const DEFAULT_RANGE_DAYS: StatsRangeDays = 7;

export const FOCUS_SCORE_MAX = 100;

/** One scored day is a number, not a trend. */
export const MIN_TREND_DAYS = 2;

export type StatsPeriod = {
  from: LocalDate;
  to: LocalDate;
  previousFrom: LocalDate;
  previousTo: LocalDate;
};

/**
 * The days a range covers, and the same number before them.
 *
 * Seven days is the calendar week, Monday to Sunday, so its bars always sit
 * under M T W T F S S and "last week" means last week. The longer ranges end
 * today.
 */
export function statsPeriod(
  rangeDays: StatsRangeDays,
  today: LocalDate,
): StatsPeriod {
  const from =
    rangeDays === 7
      ? addLocalDays(today, -localDateWeekday(today))
      : addLocalDays(today, -(rangeDays - 1));
  return {
    from,
    to: addLocalDays(from, rangeDays - 1),
    previousFrom: addLocalDays(from, -rangeDays),
    previousTo: addLocalDays(from, -1),
  };
}

/** One calendar day in the charted range. `score: null` means no entry. */
export type TrendSlot = {
  localDate: LocalDate;
  score: number | null;
  /** The best day shown, which is drawn brightest. Never a settling one. */
  isBest: boolean;
  isToday: boolean;
  /** Scored before there was a full week of data, so its bar is dimmer. */
  isSettling: boolean;
};

export type FocusTrend = {
  slots: TrendSlot[];
  /** '74', or an em dash. Always one number. */
  headline: string;
  /** What the headline is: 'Avg', 'Latest' or 'No scores'. */
  headlineLabel: string;
  /** One line under the headline: the change, or why there is none. */
  detail: string;
  /** Mean of the settled days, or null without any. */
  average: number | null;
  scoredCount: number;
  /** Against the period before, or null when the two cannot be compared. */
  change: number | null;
};

export type TriggerRow = {
  trigger: string;
  count: number;
  /** Share of the most frequent trigger, for bar width. 0-1. */
  share: number;
};

export type TriggerPatterns = {
  rows: TriggerRow[];
  /** 'Boredom', or why there is no top trigger. */
  top: string;
  /** 'From 5 check-ins · average urge 4.2' */
  basis: string;
};

export type StatFact = {
  value: string;
  /** In full, for a screen reader. */
  spoken: string;
};

export type StatisticsViewModel = {
  rangeDays: StatsRangeDays;
  from: LocalDate;
  to: LocalDate;
  title: string;
  focus: FocusTrend;
  triggers: TriggerPatterns;
  /** Focus time, which is the only time this app measures. */
  reclaimed: StatFact;
  keptRoutine: StatFact;
};

export type StatisticsQueryResult = {
  rangeDays: StatsRangeDays;
  today: LocalDate;
  scores: FocusScoreRecord[];
  previousScores: FocusScoreRecord[];
  triggerSummary: JournalTriggerSummary;
  focusTotal: FocusDurationTotal;
  /** Disabled blocks included: a removed block was still due before it went. */
  blocks: RoutineBlock[];
  completions: RoutineCompletion[];
};

const plural = (count: number, noun: string) =>
  `${count} ${noun}${count === 1 ? '' : 's'}`;

/** Fewer settled days than this is a number, not something to compare. */
const MIN_COMPARABLE_DAYS = 2;

const mean = (values: number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

function deriveFocusTrend(
  result: StatisticsQueryResult,
  period: StatsPeriod,
): FocusTrend {
  const { previousScores, today, rangeDays } = result;
  // A score with no day of data behind it is the formula's starting point, and
  // the arc shows '--' for it. The chart leaves the same gap.
  const scores = result.scores.filter(record => daysBehind(record) > 0);
  const byDate = new Map(scores.map(record => [record.localDate, record]));
  const settled = scores.filter(record => !isSettling(record));
  const before = previousScores.filter(record => !isSettling(record));
  const best = settled.length
    ? Math.max(...settled.map(record => record.score))
    : null;

  const slots = enumerateLocalDates(period.from, period.to).map(localDate => {
    const record = byDate.get(localDate);
    const settling = record !== undefined && isSettling(record);
    return {
      localDate,
      score: record?.score ?? null,
      isBest: record !== undefined && !settling && record.score === best,
      isToday: localDate === today,
      isSettling: settling,
    };
  });

  const base = { slots, scoredCount: scores.length };
  if (scores.length === 0) {
    return {
      ...base,
      headline: '—',
      headlineLabel: 'No scores',
      detail: 'Nothing scored in this range yet.',
      average: null,
      change: null,
    };
  }

  if (settled.length === 0) {
    // Nothing here is settled enough to average, so the headline is the latest
    // score: one number, the same one the arc shows.
    const latest = scores.reduce((a, b) => (a.localDate > b.localDate ? a : b));
    return {
      ...base,
      headline: String(latest.score),
      headlineLabel: 'Latest',
      detail: 'An average needs a full week of data.',
      average: null,
      change: null,
    };
  }

  const average = Math.round(mean(settled.map(record => record.score)));
  const change =
    settled.length >= MIN_COMPARABLE_DAYS &&
    before.length >= MIN_COMPARABLE_DAYS
      ? average - Math.round(mean(before.map(record => record.score)))
      : null;
  const against = RANGE_OPTIONS.find(
    option => option.days === rangeDays,
  )!.before;

  return {
    ...base,
    headline: String(average),
    headlineLabel: 'Avg',
    detail:
      change === null
        ? `From ${plural(settled.length, 'scored day')}`
        : change === 0
        ? `Same as ${against}`
        : `${change > 0 ? '+' : '−'}${Math.abs(change)} vs ${against}`,
    average,
    change,
  };
}

function deriveTriggerPatterns(
  summary: JournalTriggerSummary,
): TriggerPatterns {
  const { topTriggers, entryCount, averageUrgeIntensity } = summary;
  const max = Math.max(1, ...topTriggers.map(row => row.count));
  return {
    rows: topTriggers.map(row => ({
      trigger: row.trigger,
      count: row.count,
      share: row.count / max,
    })),
    top:
      topTriggers[0]?.trigger ??
      (entryCount === 0 ? 'No check-ins yet' : 'None tagged'),
    basis: `From ${plural(entryCount, 'check-in')}${
      averageUrgeIntensity === null
        ? ''
        : ` · average urge ${averageUrgeIntensity.toFixed(1)}`
    }`,
  };
}

/**
 * Days on which every block that was due was done.
 *
 * A block counts as due from the day it was created. One that has since been
 * removed counts as due until the day it last changed, so removing the block
 * you missed does not turn that day into a kept one.
 */
export function keptRoutineDays(
  from: LocalDate,
  to: LocalDate,
  blocks: readonly RoutineBlock[],
  completions: readonly RoutineCompletion[],
): number {
  const done = new Set(
    completions
      .filter(({ status }) => status === 'done')
      .map(({ localDate, blockId }) => `${localDate} ${blockId}`),
  );
  const lifetimes = blocks.map(block => ({
    block,
    created: localDateFromMs(block.createdAtMs),
    removed: block.isEnabled ? null : localDateFromMs(block.updatedAtMs),
  }));
  return enumerateLocalDates(from, to).filter(day => {
    // eslint-disable-next-line no-bitwise -- weekday sets are an INTEGER bitmask
    const weekdayBit = 1 << localDateWeekday(day);
    const due = lifetimes.filter(
      ({ block, created, removed }) =>
        // eslint-disable-next-line no-bitwise
        (block.daysOfWeek & weekdayBit) !== 0 &&
        created <= day &&
        (removed === null || day < removed),
    );
    return (
      due.length > 0 && due.every(({ block }) => done.has(`${day} ${block.id}`))
    );
  }).length;
}

export function deriveStatistics(
  result: StatisticsQueryResult,
): StatisticsViewModel {
  const { rangeDays, today, focusTotal, blocks } = result;
  const period = statsPeriod(rangeDays, today);
  const { from, to } = period;

  const focusTime = formatDurationMs(focusTotal.totalMs);
  const kept = keptRoutineDays(from, to, blocks, result.completions);
  const hasRoutine = blocks.length > 0;

  return {
    rangeDays,
    from,
    to,
    title: RANGE_OPTIONS.find(option => option.days === rangeDays)!.title,
    focus: deriveFocusTrend(result, period),
    triggers: deriveTriggerPatterns(result.triggerSummary),
    reclaimed: {
      value: focusTime,
      spoken: `${focusTime} of focus time, from ${plural(
        focusTotal.sessionCount,
        'session',
      )}`,
    },
    keptRoutine: hasRoutine
      ? {
          value: plural(kept, 'day'),
          spoken: `Every block done on ${plural(kept, 'day')}`,
        }
      : { value: 'No routine yet', spoken: 'No routine yet' },
  };
}
