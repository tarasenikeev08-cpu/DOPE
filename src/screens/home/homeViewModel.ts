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
import { addLocalDays } from '../../data/time/localDay';
import { isSettling, settlingRange } from '../../scoring/settling';
import {
  BLOCKING_PHASE,
  type BlockingPhase,
} from '../../features/blocking/blockingStatus';
import { dayNudge, routineAhead, type Nudge } from '../../utils/dayNudge';
import {
  formatLocalDateBrief,
  formatLocalDateLabel,
  formatLocalDateShort,
} from '../../utils/formatDate';
import { formatDurationMinutes } from '../../utils/formatDuration';
import {
  routineSegmentStatus,
  type RoutineSegmentMark,
} from '../../utils/routineSegment';

// ── Shapes the screen renders ───────────────────────────────────────────────

export type HomeFocusScore = {
  /** null until a score has been computed. */
  score: number | null;
  /**
   * The latest score is still hedged by the engine's warm-up, so it is pulled
   * toward 50 and understates the inputs. The gauge shows a range instead of a
   * number, which a caption alone would not make plain.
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
  /**
   * One short line in the arc's opening: which day the number is from when it
   * is not today's, or how much data a settling one rests on. null when the
   * number and its word already say everything.
   */
  note: string | null;
  /** All of the above in words, for a screen reader. */
  spoken: string;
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

export type HomeRoutineProgress = {
  /**
   * `none` when no routine has been built, `off-today` when one has but nothing
   * in it falls on this weekday.
   */
  state: 'none' | 'off-today' | 'ready';
  done: number;
  total: number;
  segments: RoutineSegmentMark[];
};

export type HomeViewModel = {
  today: LocalDate;
  /** 'Mon 15 Jun', and in full for a screen reader. */
  dateLabel: string;
  dateSpoken: string;
  focus: HomeFocusScore;
  blocker: HomeBlockerStatus;
  routine: HomeRoutineProgress;
  /** Ready to show: '32 min', 'None yet today'. */
  focusTime: string;
  /** 'Logged' or 'Not yet today'. */
  checkIn: string;
  /** What is left of today. */
  nudge: Nudge;
};

export type HomeDataInput = {
  today: LocalDate;
  /** Minutes from local midnight, for marking the in-progress routine block. */
  nowMinute: number;
  /** Recent scores. Only the last two are used. */
  scoreSeries: FocusScoreRecord[];
  /** Blocks scheduled for today, weekday mask already applied. */
  blocks: RoutineBlock[];
  /** Whether there are any blocks at all, on any day. */
  hasRoutine: boolean;
  completions: RoutineCompletion[];
  focusTodayMs: number;
  journalToday: JournalEntry | null;
};

// ── Derivation ──────────────────────────────────────────────────────────────

function deriveFocusScore(
  series: FocusScoreRecord[],
  today: LocalDate,
): HomeFocusScore {
  const scored = [...series].sort((a, b) =>
    a.localDate < b.localDate ? -1 : 1,
  );
  const latest = scored.length ? scored[scored.length - 1] : null;
  const previous = scored.length > 1 ? scored[scored.length - 2] : null;

  if (!latest) {
    return {
      score: null,
      isWarmingUp: false,
      daysOfData: null,
      scoreRange: null,
      settledFrom: null,
      note: null,
      spoken: 'Focus score not calculated yet.',
    };
  }

  const isWarmingUp = isSettling(latest);
  const daysOfData = latest.breakdown.daysOfData ?? null;
  const scoreRange = settlingRange(latest);
  // Real ends, from the previous scored day's own warm-up arithmetic. Only for
  // today's score: tomorrow morning still shows it, and has already seen it.
  const settledFrom =
    previous &&
    latest.localDate === today &&
    !isWarmingUp &&
    isSettling(previous)
      ? settlingRange(previous) ?? { low: previous.score, high: previous.score }
      : null;

  // Nothing scored yet today, so the number is an earlier day's. It says which,
  // rather than letting it pass for this morning's.
  const from =
    latest.localDate === today
      ? null
      : latest.localDate === addLocalDays(today, -1)
      ? 'From yesterday'
      : `From ${formatLocalDateShort(latest.localDate)}`;
  // How much data it rests on. Never framed as a task with a percentage.
  const basis = !isWarmingUp
    ? null
    : !daysOfData
    ? 'Early days'
    : `${daysOfData} ${daysOfData === 1 ? 'day' : 'days'} of data`;

  const reading =
    !isWarmingUp || !scoreRange || scoreRange.low === scoreRange.high
      ? `Focus score ${isWarmingUp ? 'settling,' : 'holding at'} ${
          latest.score
        } out of 100`
      : `Focus score settling, between ${scoreRange.low} and ${scoreRange.high} out of 100`;

  return {
    score: latest.score,
    isWarmingUp,
    daysOfData,
    scoreRange,
    settledFrom,
    note: from ?? basis,
    spoken: [
      reading,
      from,
      basis,
      isWarmingUp ? 'Reads as one number after about a week' : null,
    ]
      .filter(Boolean)
      .map(sentence => `${sentence}.`)
      .join(' '),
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

export function deriveHomeViewModel(input: HomeDataInput): HomeViewModel {
  const { today, nowMinute, completions, hasRoutine } = input;
  const focus = deriveFocusScore(input.scoreSeries, today);

  const blocks = [...input.blocks]
    .filter(block => block.isEnabled)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.startMinute - b.startMinute);
  const recorded = new Map(completions.map(c => [c.blockId, c.status]));
  const segments = blocks.map(block => ({
    id: block.id,
    status: routineSegmentStatus(
      block,
      recorded.get(block.id) ?? null,
      nowMinute,
    ),
  }));

  const focusMinutes = Math.round(input.focusTodayMs / 60_000);
  const hasCheckIn = input.journalToday !== null;

  return {
    today,
    dateLabel: formatLocalDateBrief(today),
    dateSpoken: formatLocalDateLabel(today),
    focus,
    blocker: deriveBlockerStatus(),
    routine: {
      state: !hasRoutine
        ? 'none'
        : segments.length === 0
        ? 'off-today'
        : 'ready',
      done: segments.filter(segment => segment.status === 'done').length,
      total: segments.length,
      segments,
    },
    focusTime:
      focusMinutes > 0 ? formatDurationMinutes(focusMinutes) : 'None yet today',
    checkIn: hasCheckIn ? 'Logged' : 'Not yet today',
    nudge: dayNudge({
      hasRoutine,
      scheduledToday: blocks.length,
      ahead: routineAhead(blocks, new Set(recorded.keys()), nowMinute),
      hasCheckIn,
      isScoreSettling: focus.score === null || focus.isWarmingUp,
    }),
  };
}
