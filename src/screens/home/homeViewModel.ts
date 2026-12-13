/**
 * Home — view model.
 *
 * Pure functions from the step-2 persistence models to exactly what the screen
 * renders. No component does its own arithmetic or formatting, and no component
 * touches the database — see useHomeData.ts for the reads.
 *
 * Low-data behaviour is the whole job here. A fresh install has no score, no
 * routine and no journal, so every field below has an explicit empty state and
 * nothing is ever divided by a count that might be zero.
 */
import type {
  FocusScoreRecord,
  JournalEntry,
  LocalDate,
  RoutineBlock,
  RoutineCompletion,
} from '../../data/models';
import { enumerateLocalDates } from '../../data/time/localDay';
import { formatLocalDateLabel } from '../../utils/formatDate';
import { formatDurationMinutes } from '../../utils/formatDuration';
import { formatMinuteOfDay } from '../../utils/formatTime';

// ── Formatting ──────────────────────────────────────────────────────────────

/** '2026-06-15' -> 'Monday 15 June'. Re-exported so Home and Journal agree. */
export const formatDateLabel = formatLocalDateLabel;

/** Minutes from local midnight -> '21:40'. Shared with the Routine screen. */
export const formatTimeOfDay = formatMinuteOfDay;

/** 48 -> '48 min'; 95 -> '1h 35m'. Shared with Statistics. */
export const formatDuration = formatDurationMinutes;

// ── Shapes the screen renders ───────────────────────────────────────────────

export type TrendDirection = 'up' | 'down' | 'flat';

import {
  BLOCKING_PHASE,
  canEnforce,
  type BlockingPhase,
} from '../../features/blocking/blockingStatus';

export type ScoreTrend = {
  direction: TrendDirection;
  /** Absolute change against the previous scored day. */
  delta: number;
  comparisonLabel: string;
};

export type SparklinePoint = {
  localDate: LocalDate;
  /** null means no score that day — a gap, NOT a zero. */
  score: number | null;
  isCurrent: boolean;
};

export type HomeFocusScore = {
  /** null until a score has been computed. */
  score: number | null;
  trend: ScoreTrend | null;
  sparkline: SparklinePoint[];
  /** False below two scored days: one point is a number, not a trend. */
  hasTrend: boolean;
  rangeLabel: string;
  /**
   * A second line under the meta, when there is something true to add that
   * the spec's fixed copy cannot carry — why there is no trend yet, or that
   * a settling number resolves after about a week. null when there is not.
   */
  footnote: string | null;
  /**
   * The latest score is still hedged by the engine's warm-up, so it is pulled
   * toward 50 and understates the inputs. Shown as a caption rather than left
   * implicit: 57 on day one looks like a settled reading otherwise.
   */
  isWarmingUp: boolean;
  /** Days of data behind the latest score; null when the engine did not say. */
  daysOfData: number | null;
  /**
   * While warming up, the band the settled score could land in given today's
   * data — NOT a fixed +/- spread.
   *
   * The engine pulls the score toward 50 by `warmUpFactor`, which is purely a
   * function of elapsed days. Hold the other hedge (`breadthFactor`, a property
   * of today's inputs rather than of time) fixed and remove the time hedge, and
   * you get the reading the same behaviour would produce at full confidence:
   *
   *     settledEquivalent = 50 + (rawValue - 50) x breadthFactor
   *
   * The honest claim today is that the number sits between what is shown and
   * that value. The band narrows every day as `warmUpFactor` climbs, and
   * closes exactly when it reaches 1 on day seven, because the two endpoints
   * become the same number. The collapse is arithmetic, not a staged reveal.
   *
   * null once settled, when there is no score, or when the engine gave no raw
   * value to work from. `low === high` is possible and legitimate: a user whose
   * raw value is exactly 50 has nothing to resolve.
   */
  scoreRange: { low: number; high: number } | null;
};

/**
 * Blocking status.
 *
 * `isEnforcing` is always false in this build: the blocker is a native Screen
 * Time module that does not exist yet (step 11). Home therefore reports that it
 * is not set up, and never infers "blocking active" from a routine window —
 * a routine block says what the user intends to do, not that any app is
 * actually being withheld.
 */
export type HomeBlockerStatus = {
  isEnforcing: boolean;
  /** Which of the three honest states blocking is in. See blockingStatus.ts. */
  phase: BlockingPhase;
  /** How many categories the user chose during onboarding. */
  intentCount: number;
};

export type RoutineSegmentStatus =
  | 'done'
  | 'active'
  | 'pending'
  | 'skipped'
  | 'missed';

export type RoutineSegment = {
  id: string;
  label: string;
  timeLabel: string;
  status: RoutineSegmentStatus;
};

export type HomeRoutineProgress = {
  /** 'none' when no routine is configured for today at all. */
  state: 'none' | 'ready';
  done: number;
  total: number;
  segments: RoutineSegment[];
  upNextLabel: string | null;
};

export type HomeQuickEntries = {
  journalCaption: string;
  journalDone: boolean;
  soundwavesCaption: string;
};

export type HomeViewModel = {
  today: LocalDate;
  dateLabel: string;
  focus: HomeFocusScore;
  blocker: HomeBlockerStatus;
  routine: HomeRoutineProgress;
  quick: HomeQuickEntries;
};

export type HomeDataInput = {
  today: LocalDate;
  /** First day of the sparkline window. */
  from: LocalDate;
  /** Minutes from local midnight, for marking the in-progress routine block. */
  nowMinute: number;
  scoreSeries: FocusScoreRecord[];
  /** Blocks scheduled for today, weekday mask already applied. */
  blocks: RoutineBlock[];
  completions: RoutineCompletion[];
  focusTodayMs: number;
  journalToday: JournalEntry | null;
  blockerIntentCount: number;
};

// ── Derivation ──────────────────────────────────────────────────────────────

function deriveFocusScore(
  series: FocusScoreRecord[],
  from: LocalDate,
  today: LocalDate,
): HomeFocusScore {
  const scored = [...series].sort((a, b) =>
    a.localDate < b.localDate ? -1 : 1,
  );
  const byDate = new Map(
    scored.map(record => [record.localDate, record.score]),
  );

  const latest = scored.length ? scored[scored.length - 1] : null;
  const previous = scored.length > 1 ? scored[scored.length - 2] : null;

  // A score still inside the engine's warm-up is deliberately pulled toward
  // 50, and the pull weakens each day. Two such days therefore differ even
  // when the behaviour behind them was identical — day one to day two reads
  // "up 7" for a user who did exactly the same thing. Claiming that as a trend
  // would be inventing improvement out of the formula, so no trend is shown
  // until both compared days are reported at full strength. Same conservatism
  // as the attempts comparison on Statistics.
  const isHedged = (record: FocusScoreRecord) =>
    (record.breakdown.warmUpFactor ?? 1) < 1;

  let trend: ScoreTrend | null = null;
  if (latest && previous && !isHedged(latest) && !isHedged(previous)) {
    const delta = latest.score - previous.score;
    // Only call it "yesterday" when it actually is: with sparse data the
    // previous scored day can be a week back.
    const isConsecutive =
      enumerateLocalDates(previous.localDate, latest.localDate).length === 2;
    trend = {
      direction: delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat',
      delta: Math.abs(delta),
      comparisonLabel: isConsecutive ? 'vs yesterday' : 'vs previous',
    };
  }

  // One slot per day in the window, so gaps read as gaps rather than
  // compressing the time axis.
  const sparkline: SparklinePoint[] = enumerateLocalDates(from, today).map(
    localDate => ({
      localDate,
      score: byDate.get(localDate) ?? null,
      isCurrent: localDate === latest?.localDate,
    }),
  );

  const hasTrend = trend !== null;
  const isWarmingUp = latest !== null && isHedged(latest);
  const daysOfData = latest?.breakdown.daysOfData ?? null;

  const scoreRange = (() => {
    if (!latest || !isWarmingUp) {
      return null;
    }
    const { rawValue, breadthFactor } = latest.breakdown;
    if (rawValue === null || rawValue === undefined) {
      return null;
    }
    const settledEquivalent = Math.round(
      50 + (rawValue - 50) * (breadthFactor ?? 1),
    );
    return {
      low: Math.min(latest.score, settledEquivalent),
      high: Math.max(latest.score, settledEquivalent),
    };
  })();

  // The line under the state word. The spec fixes both readings: the settled
  // state names the measure, the settling state names how much data it rests
  // on. Neither frames warm-up as a task with a completion percentage.
  const rangeLabel = (() => {
    if (scored.length === 0) {
      return 'No score yet';
    }
    if (isWarmingUp) {
      return daysOfData === null
        ? 'Early days'
        : `${daysOfData} ${daysOfData === 1 ? 'day' : 'days'} of data`;
    }
    return 'Focus index \u00B7 of 100';
  })();

  // The spec's settled line names the measure and nothing else, which is right
  // until the absence of a trend needs explaining. One scored day is a number,
  // not a trend, and saying so is better than leaving a user to wonder why the
  // comparison is missing.
  const footnote = (() => {
    if (isWarmingUp) {
      return 'Reads as one number after about a week.';
    }
    if (scored.length === 1) {
      return 'One day scored — a trend needs two.';
    }
    return null;
  })();

  return {
    score: latest?.score ?? null,
    trend,
    sparkline,
    hasTrend,
    rangeLabel,
    footnote,
    isWarmingUp,
    daysOfData,
    scoreRange,
  };
}

function deriveBlockerStatus(intentCount: number): HomeBlockerStatus {
  return {
    // Not inferred: nothing in this build can block an app, so there is no
    // state in which this could truthfully be true. `canEnforce` is the gate.
    isEnforcing: canEnforce() && false,
    phase: BLOCKING_PHASE,
    intentCount,
  };
}

function deriveRoutineProgress(
  blocks: RoutineBlock[],
  completions: RoutineCompletion[],
  nowMinute: number,
): HomeRoutineProgress {
  const ordered = [...blocks]
    .filter(b => b.isEnabled)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.startMinute - b.startMinute);

  const byBlockId = new Map(completions.map(c => [c.blockId, c]));

  const segments: RoutineSegment[] = ordered.map(block => {
    const recorded = byBlockId.get(block.id);
    let status: RoutineSegmentStatus;
    if (recorded) {
      status = recorded.status;
    } else if (nowMinute >= block.startMinute && nowMinute < block.endMinute) {
      status = 'active';
    } else {
      status = 'pending';
    }
    return {
      id: block.id,
      label: block.label,
      timeLabel: formatTimeOfDay(block.startMinute),
      status,
    };
  });

  const upNext =
    segments.find(s => s.status === 'active') ??
    segments.find(s => s.status === 'pending') ??
    null;

  return {
    // Without this, a brand-new user saw "0 / 0" and "Routine complete",
    // because nothing left to do and nothing to do look identical in counts.
    state: segments.length === 0 ? 'none' : 'ready',
    done: segments.filter(s => s.status === 'done').length,
    total: segments.length,
    segments,
    upNextLabel: upNext ? `${upNext.label} · ${upNext.timeLabel}` : null,
  };
}

function deriveQuickEntries(
  journalToday: JournalEntry | null,
  focusTodayMs: number,
): HomeQuickEntries {
  const minutes = Math.round(focusTodayMs / 60_000);
  return {
    journalDone: journalToday !== null,
    journalCaption: journalToday ? 'Checked in' : 'Not checked in',
    soundwavesCaption:
      minutes > 0 ? `${formatDuration(minutes)} today` : 'Nothing played yet',
  };
}

export function deriveHomeViewModel(input: HomeDataInput): HomeViewModel {
  return {
    today: input.today,
    dateLabel: formatDateLabel(input.today),
    focus: deriveFocusScore(input.scoreSeries, input.from, input.today),
    blocker: deriveBlockerStatus(input.blockerIntentCount),
    routine: deriveRoutineProgress(
      input.blocks,
      input.completions,
      input.nowMinute,
    ),
    quick: deriveQuickEntries(input.journalToday, input.focusTodayMs),
  };
}
