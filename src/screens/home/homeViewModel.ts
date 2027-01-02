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
import {
  BLOCKING_PHASE,
  type BlockingPhase,
} from '../../features/blocking/blockingStatus';
import {
  calibrationState,
  daysBehind,
  type CalibrationState,
} from '../../utils/calibration';
import { MIN_TREND_DAYS } from '../statistics/statisticsViewModel';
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
  /** Which of the gauge's three states this is. See utils/calibration.ts. */
  state: CalibrationState;
  /** null exactly when `state` is 'none'. */
  score: number | null;
  /** Days of data behind it, for the calibration pill. */
  daysOfData: number;
  /** Calibration ended today. The gauge goes from grey to its accent once. */
  justSettled: boolean;
  /** Which day the number is from, when that is not today. */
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
  /** '32 min', or null when there is none yet and the tile asks for some. */
  focusTime: string | null;
  hasCheckIn: boolean;
  /** Enough scored days for a trend. Without it there is nothing to show. */
  hasTrends: boolean;
  /** What is left of today. */
  nudge: Nudge;
};

export type HomeDataInput = {
  today: LocalDate;
  /** Minutes from local midnight, for marking the in-progress routine block. */
  nowMinute: number;
  /** Recent scores. Only the last two are used. */
  scoreSeries: FocusScoreRecord[];
  /** Days with a reading, over the longest range This week can show. */
  scoredDays: number;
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
  const state = calibrationState(latest);

  if (!latest || state === 'none') {
    return {
      state: 'none',
      score: null,
      daysOfData: 0,
      justSettled: false,
      note: null,
      spoken: 'No focus score yet.',
    };
  }

  // Nothing scored yet today, so the number is an earlier day's. It says which,
  // rather than letting it pass for this morning's.
  const note =
    latest.localDate === today
      ? null
      : latest.localDate === addLocalDays(today, -1)
      ? 'From yesterday'
      : `From ${formatLocalDateShort(latest.localDate)}`;

  return {
    state,
    score: latest.score,
    daysOfData: daysBehind(latest),
    // Only for today's score: tomorrow morning still shows it, and has already
    // seen it happen.
    justSettled:
      state === 'settled' &&
      latest.localDate === today &&
      previous !== null &&
      calibrationState(previous) !== 'settled',
    note,
    spoken: [
      `Focus score ${state === 'settled' ? 'holding at' : 'so far,'} ${
        latest.score
      } out of 100`,
      note,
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
    focusTime: focusMinutes > 0 ? formatDurationMinutes(focusMinutes) : null,
    hasCheckIn,
    hasTrends: input.scoredDays >= MIN_TREND_DAYS,
    nudge: dayNudge({
      hasRoutine,
      scheduledToday: blocks.length,
      ahead: routineAhead(blocks, new Set(recorded.keys()), nowMinute),
      hasCheckIn,
      isScoreSettling: focus.state !== 'settled',
    }),
  };
}
