/**
 * Statistics — pure derivation from repository results to what the screen
 * renders. No queries here; see useStatistics.ts for those.
 *
 * Data-integrity rules applied throughout:
 *  - the Focus Score chart is drawn on a ZERO baseline across the full 0-100
 *    index, so a 6-point move looks like a 6-point move;
 *  - a day with no score is rendered as a gap, never as a zero bar — those
 *    mean completely different things;
 *  - nothing is charted from a single point; every section has an explicit
 *    low-data state instead.
 */
import type {
  FocusDurationTotal,
  FocusScoreRecord,
  JournalTriggerSummary,
  LocalDate,
} from '../../data/models';
import { enumerateLocalDates } from '../../data/time/localDay';
import { isSettling, settlingRange } from '../../scoring/settling';

export const RANGE_OPTIONS = [
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
] as const;

export type StatsRangeDays = (typeof RANGE_OPTIONS)[number]['days'];
export const DEFAULT_RANGE_DAYS: StatsRangeDays = 30;

export const FOCUS_SCORE_MAX = 100;

export type TrendDirection = 'up' | 'down' | 'flat';

/** One calendar day in the charted range. `score: null` means no entry. */
export type TrendSlot = {
  localDate: LocalDate;
  score: number | null;
  /** The most recent scored day in the range — highlighted in the chart. */
  isLatest: boolean;
  /** That day's score was still settling, so its bar is steel. */
  isSettling: boolean;
};

export type FocusTrendState = 'empty' | 'single' | 'ready';

export type FocusTrend = {
  state: FocusTrendState;
  slots: TrendSlot[];
  scoredCount: number;
  totalDays: number;
  latest: number | null;
  /** How to print the latest score: a band while it is settling. */
  latestLabel: string;
  isSettling: boolean;
  average: number | null;
  best: number | null;
  /** First settled day to last. null until there are two settled days. */
  change: number | null;
  direction: TrendDirection | null;
  /** States the finding, not the chart type. */
  finding: string;
  coverage: string;
};

export type TriggerRow = {
  trigger: string;
  count: number;
  /** Share of the most frequent trigger, for bar width. 0-1. */
  share: number;
};

export type TriggerPatterns = {
  state: 'empty' | 'ready';
  rows: TriggerRow[];
  entryCount: number;
  taggedEntryCount: number;
  averageUrgeIntensity: number | null;
  finding: string;
};

export type ReclaimedFocus = {
  state: 'empty' | 'ready';
  totalMs: number;
  sessionCount: number;
  perDayMs: number;
};

export type ReclaimedAttempts = {
  state: 'empty' | 'ready';
  count: number;
  previousCount: number;
  /** Negative is an improvement. Null when there is nothing to compare to. */
  change: number | null;
  direction: TrendDirection | null;
  hasComparison: boolean;
};

export type StatisticsViewModel = {
  rangeDays: StatsRangeDays;
  from: LocalDate;
  to: LocalDate;
  focus: FocusTrend;
  triggers: TriggerPatterns;
  reclaimedFocus: ReclaimedFocus;
  reclaimedAttempts: ReclaimedAttempts;
};

export type StatisticsQueryResult = {
  rangeDays: StatsRangeDays;
  from: LocalDate;
  to: LocalDate;
  scores: FocusScoreRecord[];
  averageScore: number | null;
  triggerSummary: JournalTriggerSummary;
  focusTotal: FocusDurationTotal;
  attemptsTotal: number;
  previousAttemptsTotal: number;
  /** False when the range extends past the first day we have any data for. */
  hasPreviousPeriodData: boolean;
};

function directionOf(change: number): TrendDirection {
  return change > 0 ? 'up' : change < 0 ? 'down' : 'flat';
}

function deriveFocusTrend(
  scores: FocusScoreRecord[],
  averageScore: number | null,
  from: LocalDate,
  to: LocalDate,
): FocusTrend {
  const byDate = new Map(scores.map(record => [record.localDate, record]));
  const days = enumerateLocalDates(from, to);
  const scored = scores
    .slice()
    .sort((a, b) => (a.localDate < b.localDate ? -1 : 1));

  const latestDate = scored.length ? scored[scored.length - 1].localDate : null;

  const slots: TrendSlot[] = days.map(localDate => {
    const record = byDate.get(localDate);
    return {
      localDate,
      score: record?.score ?? null,
      isLatest: localDate === latestDate,
      isSettling: record !== undefined && isSettling(record),
    };
  });

  const values = scored.map(record => record.score);
  const latest = values.length ? values[values.length - 1] : null;
  const best = values.length ? Math.max(...values) : null;

  // Only settled days are compared, as on Home. A settling score is held near
  // 50 and released a little each day, so it climbs on identical behaviour;
  // calling that "up 12 points" would be reporting the formula.
  const latestRecord = scored.length ? scored[scored.length - 1] : null;
  const settling = latestRecord !== null && isSettling(latestRecord);
  const settled = scored.filter(record => !isSettling(record));
  const change =
    !settling && settled.length >= 2
      ? settled[settled.length - 1].score - settled[0].score
      : null;
  const range = latestRecord ? settlingRange(latestRecord) : null;
  const latestLabel =
    latest === null
      ? '—'
      : range && range.low !== range.high
      ? `${range.low}–${range.high}`
      : String(latest);

  // One point is a number, not a trend — never chart it.
  const state: FocusTrendState =
    values.length === 0 ? 'empty' : values.length === 1 ? 'single' : 'ready';

  const finding = (() => {
    if (state === 'empty') {
      return 'No scores recorded yet';
    }
    if (state === 'single') {
      return 'One day scored — a trend needs two';
    }
    if (change === null) {
      return 'Still settling — too early for a trend';
    }
    if (change > 0) {
      return `Up ${change} ${change === 1 ? 'point' : 'points'}`;
    }
    if (change < 0) {
      return `Down ${Math.abs(change)} ${
        Math.abs(change) === 1 ? 'point' : 'points'
      }`;
    }
    return 'Holding steady';
  })();

  return {
    state,
    slots,
    scoredCount: values.length,
    totalDays: days.length,
    latest,
    latestLabel,
    isSettling: settling,
    best,
    average: averageScore,
    change,
    direction: change === null ? null : directionOf(change),
    finding,
    coverage: `${values.length} of ${days.length} days scored`,
  };
}

function deriveTriggerPatterns(
  summary: JournalTriggerSummary,
): TriggerPatterns {
  const max = summary.topTriggers.reduce(
    (highest, row) => Math.max(highest, row.count),
    0,
  );
  const rows: TriggerRow[] = summary.topTriggers.map(row => ({
    trigger: row.trigger,
    count: row.count,
    share: max === 0 ? 0 : row.count / max,
  }));

  const state: 'empty' | 'ready' = rows.length === 0 ? 'empty' : 'ready';
  const finding =
    state === 'empty'
      ? summary.entryCount === 0
        ? 'No check-ins in this range'
        : 'No triggers tagged yet'
      : `${rows[0].trigger} comes up most`;

  return {
    state,
    rows,
    entryCount: summary.entryCount,
    taggedEntryCount: summary.taggedEntryCount,
    averageUrgeIntensity: summary.averageUrgeIntensity,
    finding,
  };
}

function deriveReclaimedFocus(
  total: FocusDurationTotal,
  totalDays: number,
): ReclaimedFocus {
  return {
    state: total.sessionCount === 0 ? 'empty' : 'ready',
    totalMs: total.totalMs,
    sessionCount: total.sessionCount,
    perDayMs: totalDays === 0 ? 0 : Math.round(total.totalMs / totalDays),
  };
}

function deriveReclaimedAttempts(
  count: number,
  previousCount: number,
  hasPreviousPeriodData: boolean,
): ReclaimedAttempts {
  // Without a comparable previous period, a delta would be meaningless: a
  // first-time user's "0 before" is absence of data, not an absence of opens.
  const hasComparison = hasPreviousPeriodData;
  const change = hasComparison ? count - previousCount : null;
  return {
    state: count === 0 && !hasComparison ? 'empty' : 'ready',
    count,
    previousCount,
    change,
    direction: change === null ? null : directionOf(change),
    hasComparison,
  };
}

export function deriveStatistics(
  result: StatisticsQueryResult,
): StatisticsViewModel {
  const focus = deriveFocusTrend(
    result.scores,
    result.averageScore,
    result.from,
    result.to,
  );
  return {
    rangeDays: result.rangeDays,
    from: result.from,
    to: result.to,
    focus,
    triggers: deriveTriggerPatterns(result.triggerSummary),
    reclaimedFocus: deriveReclaimedFocus(result.focusTotal, focus.totalDays),
    reclaimedAttempts: deriveReclaimedAttempts(
      result.attemptsTotal,
      result.previousAttemptsTotal,
      result.hasPreviousPeriodData,
    ),
  };
}
