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
import {
  routineSegmentStatus,
  type RoutineSegmentMark,
} from '../../utils/routineSegment';
import type {
  FocusScoreRecord,
  JournalEntry,
  LocalDate,
  RoutineBlock,
  RoutineCompletion,
} from '../../data/models';
import { addLocalDays, enumerateLocalDates } from '../../data/time/localDay';
import { isSettling, settlingRange } from '../../scoring/settling';
import {
  BLOCKING_PHASE,
  type BlockingPhase,
} from '../../features/blocking/blockingStatus';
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
  /** That day's score was still settling, so its bar is steel. */
  isSettling: boolean;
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
  /** The band the score could settle in. null once settled. See settling.ts. */
  scoreRange: { low: number; high: number } | null;
  /**
   * The last range there was, on the one day it closes into a number; null on
   * every other day. The gauge plays the collapse from here.
   */
  settledFrom: { low: number; high: number } | null;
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
};

export type RoutineSegment = RoutineSegmentMark & {
  label: string;
  timeLabel: string;
};

export type HomeRoutineProgress = {
  /** 'none' when no routine is configured for today at all. */
  state: 'none' | 'ready';
  done: number;
  total: number;
  segments: RoutineSegment[];
  upNextLabel: string | null;
  /** Blocks that have ended without being ticked or skipped. */
  unmarkedPast: number;
};

export type HomeQuickEntries = {
  /** The full sentence, for a screen reader. */
  journalCaption: string;
  journalDone: boolean;
  /** What the card shows large. */
  journalValue: string;
  soundwavesCaption: string;
  focusTime: { value: string; unit?: string };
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
  const byDate = new Map(scored.map(record => [record.localDate, record]));

  const latest = scored.length ? scored[scored.length - 1] : null;
  const previous = scored.length > 1 ? scored[scored.length - 2] : null;

  // A score still inside the engine's warm-up is deliberately pulled toward
  // 50, and the pull weakens each day. Two such days therefore differ even
  // when the behaviour behind them was identical — day one to day two reads
  // "up 7" for a user who did exactly the same thing. Claiming that as a trend
  // would be inventing improvement out of the formula, so no trend is shown
  // until both compared days are reported at full strength. Same conservatism
  // as the attempts comparison on Statistics.
  let trend: ScoreTrend | null = null;
  if (latest && previous && !isSettling(latest) && !isSettling(previous)) {
    const delta = latest.score - previous.score;
    // Only call it "yesterday" when it actually is: with sparse data the
    // previous scored day can be a week back, and before today has a score the
    // number on show is yesterday's own.
    const isYesterday =
      latest.localDate === today &&
      previous.localDate === addLocalDays(today, -1);
    trend = {
      direction: delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat',
      delta: Math.abs(delta),
      comparisonLabel: isYesterday ? 'vs yesterday' : 'vs previous',
    };
  }

  // One slot per day in the window, so gaps read as gaps rather than
  // compressing the time axis.
  const sparkline: SparklinePoint[] = enumerateLocalDates(from, today).map(
    localDate => ({
      localDate,
      score: byDate.get(localDate)?.score ?? null,
      isSettling: scored.some(
        record => record.localDate === localDate && isSettling(record),
      ),
      isCurrent: localDate === latest?.localDate,
    }),
  );

  const hasTrend = trend !== null;
  const isWarmingUp = latest !== null && isSettling(latest);
  const daysOfData = latest?.breakdown.daysOfData ?? null;

  const scoreRange = latest ? settlingRange(latest) : null;
  // Real ends, from the previous scored day's own warm-up arithmetic. Only for
  // today's score: tomorrow morning still shows it, and has already seen it.
  const settledFrom =
    previous &&
    latest?.localDate === today &&
    !isWarmingUp &&
    isSettling(previous)
      ? settlingRange(previous) ?? { low: previous.score, high: previous.score }
      : null;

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
    const notes: string[] = [];
    if (latest && latest.localDate !== today) {
      // Nothing scored yet today, so the number is an earlier day's. It says
      // which, rather than letting it pass for this morning's.
      notes.push(
        latest.localDate === addLocalDays(today, -1)
          ? 'From yesterday.'
          : `From ${formatDateLabel(latest.localDate)}.`,
      );
    }
    if (isWarmingUp) {
      notes.push('Reads as one number after about a week.');
    } else if (scored.length === 1) {
      notes.push('One day scored — a trend needs two.');
    }
    return notes.length > 0 ? notes.join(' ') : null;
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
    settledFrom,
  };
}

function deriveBlockerStatus(): HomeBlockerStatus {
  return {
    // Not inferred: nothing in this build can block an app, so there is no
    // state in which this could truthfully be true.
    isEnforcing: false,
    phase: BLOCKING_PHASE,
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

  const segments: RoutineSegment[] = ordered.map(block => ({
    id: block.id,
    label: block.label,
    timeLabel: formatTimeOfDay(block.startMinute),
    status: routineSegmentStatus(
      block,
      byBlockId.get(block.id)?.status ?? null,
      nowMinute,
    ),
  }));

  // Nothing recorded for these. One whose time has passed cannot be "next", so
  // it is counted instead: the note has to say so, not "Routine complete".
  const unmarked = ordered.filter(block => !byBlockId.has(block.id));
  const upNext =
    unmarked
      .filter(block => block.endMinute > nowMinute)
      .sort((a, b) => a.startMinute - b.startMinute)[0] ?? null;

  return {
    // Without this, a brand-new user saw "0 / 0" and "Routine complete",
    // because nothing left to do and nothing to do look identical in counts.
    state: segments.length === 0 ? 'none' : 'ready',
    done: segments.filter(s => s.status === 'done').length,
    total: segments.length,
    segments,
    upNextLabel: upNext
      ? `${upNext.label} · ${formatTimeOfDay(upNext.startMinute)}`
      : null,
    unmarkedPast: unmarked.filter(block => block.endMinute <= nowMinute).length,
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
    journalValue: journalToday ? 'Done' : 'Not yet',
    soundwavesCaption:
      minutes > 0 ? `${formatDuration(minutes)} today` : 'Nothing played yet',
    // "48 min" splits into a numeral and its unit; "1h 35m" is already both.
    focusTime:
      minutes < 60
        ? { value: String(minutes), unit: 'min' }
        : { value: formatDuration(minutes) },
  };
}

export function deriveHomeViewModel(input: HomeDataInput): HomeViewModel {
  return {
    today: input.today,
    dateLabel: formatDateLabel(input.today),
    focus: deriveFocusScore(input.scoreSeries, input.from, input.today),
    blocker: deriveBlockerStatus(),
    routine: deriveRoutineProgress(
      input.blocks,
      input.completions,
      input.nowMinute,
    ),
    quick: deriveQuickEntries(input.journalToday, input.focusTodayMs),
  };
}
