/**
 * Home — view model.
 *
 * Pure functions from the step-2 persistence models to exactly what the screen
 * renders. This is the seam that makes the static shell a drop-in: today it is
 * fed hardcoded mocks, later the same function is fed repository reads. No
 * component does its own arithmetic or formatting.
 */
import type {
  BlockAttemptDay,
  FocusDurationDay,
  FocusScoreRecord,
  JournalEntry,
  LocalDate,
  RoutineBlock,
  RoutineBlockKind,
  RoutineCompletion,
} from '../../data/models';
import { localDateWeekday } from '../../data/time/localDay';

/** Kinds that mean "apps are blocked while this window is open". */
const ENFORCING_KINDS: readonly RoutineBlockKind[] = [
  'no_phone',
  'focus',
  'wind_down',
];

const WEEKDAY_NAMES = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

// ── Formatting ──────────────────────────────────────────────────────────────

/** '2026-06-15' -> 'Monday 15 June' */
export function formatDateLabel(localDate: LocalDate): string {
  const [, month, day] = localDate.split('-');
  const weekday = WEEKDAY_NAMES[localDateWeekday(localDate)];
  return `${weekday} ${Number(day)} ${MONTH_NAMES[Number(month) - 1]}`;
}

/** Minutes from local midnight -> '21:40' (24h; calm and unambiguous). */
export function formatTimeOfDay(minuteOfDay: number): string {
  const normalised = ((minuteOfDay % 1440) + 1440) % 1440;
  const hours = Math.floor(normalised / 60);
  const minutes = normalised % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(
    2,
    '0',
  )}`;
}

/** 48 -> '48 min'; 95 -> '1h 35m' */
export function formatDuration(minutes: number): string {
  const whole = Math.max(0, Math.round(minutes));
  if (whole < 60) {
    return `${whole} min`;
  }
  const hours = Math.floor(whole / 60);
  const rest = whole % 60;
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}

// ── Shapes the screen renders ───────────────────────────────────────────────

export type TrendDirection = 'up' | 'down' | 'flat';

export type ScoreTrend = {
  direction: TrendDirection;
  /** Absolute change against the previous recorded day. */
  delta: number;
  comparisonLabel: string;
};

export type SparklinePoint = {
  localDate: LocalDate;
  score: number;
  isCurrent: boolean;
};

export type HomeFocusScore = {
  /** null when today has no score yet. */
  score: number | null;
  trend: ScoreTrend | null;
  sparkline: SparklinePoint[];
  rangeLabel: string;
};

export type HomeBlockStatus = {
  isActive: boolean;
  currentLabel: string | null;
  /** Minutes until the open window closes. */
  minutesRemaining: number | null;
  nextLabel: string | null;
  nextTimeLabel: string | null;
  attemptsToday: number;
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
  block: HomeBlockStatus;
  routine: HomeRoutineProgress;
  quick: HomeQuickEntries;
};

export type HomeDataInput = {
  today: LocalDate;
  /** Minutes from local midnight. */
  nowMinute: number;
  scoreSeries: FocusScoreRecord[];
  blocks: RoutineBlock[];
  completions: RoutineCompletion[];
  attempts: BlockAttemptDay | null;
  focusToday: FocusDurationDay | null;
  journalToday: JournalEntry | null;
};

// ── Derivation ──────────────────────────────────────────────────────────────

function deriveFocusScore(
  series: FocusScoreRecord[],
  today: LocalDate,
): HomeFocusScore {
  const ordered = [...series].sort((a, b) =>
    a.localDate < b.localDate ? -1 : 1,
  );

  const todayRecord = ordered.find(r => r.localDate === today) ?? null;
  const previous = ordered.filter(r => r.localDate < today).pop() ?? null;

  let trend: ScoreTrend | null = null;
  if (todayRecord && previous) {
    const delta = todayRecord.score - previous.score;
    trend = {
      direction: delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat',
      delta: Math.abs(delta),
      comparisonLabel: 'vs yesterday',
    };
  }

  return {
    score: todayRecord?.score ?? null,
    trend,
    sparkline: ordered.map(record => ({
      localDate: record.localDate,
      score: record.score,
      isCurrent: record.localDate === today,
    })),
    rangeLabel:
      ordered.length > 1
        ? `Last ${ordered.length} days`
        : 'Not enough data yet',
  };
}

function deriveBlockStatus(
  blocks: RoutineBlock[],
  nowMinute: number,
  attempts: BlockAttemptDay | null,
): HomeBlockStatus {
  const enforcing = blocks
    .filter(b => b.isEnabled && ENFORCING_KINDS.includes(b.kind))
    .sort((a, b) => a.startMinute - b.startMinute);

  const current =
    enforcing.find(
      b => nowMinute >= b.startMinute && nowMinute < b.endMinute,
    ) ?? null;
  const next = enforcing.find(b => b.startMinute > nowMinute) ?? null;

  return {
    isActive: current !== null,
    currentLabel: current?.label ?? null,
    minutesRemaining: current ? current.endMinute - nowMinute : null,
    nextLabel: next?.label ?? null,
    nextTimeLabel: next ? formatTimeOfDay(next.startMinute) : null,
    attemptsToday: attempts?.attemptCount ?? 0,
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
    done: segments.filter(s => s.status === 'done').length,
    total: segments.length,
    segments,
    upNextLabel: upNext ? `${upNext.label} · ${upNext.timeLabel}` : null,
  };
}

function deriveQuickEntries(
  journalToday: JournalEntry | null,
  focusToday: FocusDurationDay | null,
): HomeQuickEntries {
  const minutes = Math.round((focusToday?.totalMs ?? 0) / 60_000);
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
    focus: deriveFocusScore(input.scoreSeries, input.today),
    block: deriveBlockStatus(input.blocks, input.nowMinute, input.attempts),
    routine: deriveRoutineProgress(
      input.blocks,
      input.completions,
      input.nowMinute,
    ),
    quick: deriveQuickEntries(input.journalToday, input.focusToday),
  };
}
