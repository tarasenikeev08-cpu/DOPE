/**
 * Home — hardcoded mock data for the static shell (build step 3).
 *
 * Every value is typed with the REAL persistence models from step 2, so wiring
 * this screen up later is a drop-in: replace these constants with repository
 * reads that return the same types, and `deriveHomeViewModel` is unchanged.
 *
 *   MOCK_SCORE_SERIES        -> data.focusScores.getSeries(from, to)
 *   MOCK_ROUTINE_BLOCKS      -> data.routine.listBlocksForDate(today)
 *   MOCK_ROUTINE_COMPLETIONS -> data.routine.getCompletions(today)
 *   MOCK_BLOCK_ATTEMPTS      -> data.blockAttempts.getByDate(today)
 *   MOCK_FOCUS_TODAY         -> data.focusSessions.totalsByDate(today, today)
 *   MOCK_LATEST_JOURNAL      -> data.journal.getByDate(today)
 *
 * NOTHING here touches the database. The screen is deliberately inert.
 */
import type {
  BlockAttemptDay,
  FocusDurationDay,
  FocusScoreRecord,
  JournalEntry,
  LocalDate,
  RoutineBlock,
  RoutineCompletion,
} from '../../data/models';
import { EVERY_DAY, WEEKDAYS_ONLY } from '../../data/models';
import { addLocalDays } from '../../data/time/localDay';

const MINUTE_MS = 60_000;

/** The moment the shell pretends it is: Monday 2026-06-15, 11:12 local. */
export const MOCK_TODAY: LocalDate = '2026-06-15';
export const MOCK_NOW_MINUTE = 11 * 60 + 12;

const todayAtMs = (minuteOfDay: number) =>
  Date.parse(`${MOCK_TODAY}T00:00:00Z`) + minuteOfDay * MINUTE_MS;

// ── Focus Score: 14-day series ending today ─────────────────────────────────
// Trending up, with the natural wobble real behavioural data has.
const SCORES: number[] = [
  52, 49, 57, 55, 61, 58, 64, 62, 60, 67, 65, 71, 70, 74,
];

export const MOCK_SCORE_SERIES: FocusScoreRecord[] = SCORES.map(
  (score, index) => {
    const localDate = addLocalDays(MOCK_TODAY, index - (SCORES.length - 1));
    return {
      localDate,
      score,
      breakdown: {
        blockedAttempts: Math.max(0, 12 - Math.round(score / 8)),
        routineAdherence: Math.min(1, score / 100 + 0.1),
        journalFocusRating: Math.max(1, Math.round(score / 20)),
        journalUrgeIntensity: Math.max(0, 5 - Math.round(score / 20)),
        focusMinutes: Math.round(score * 0.7),
      },
      computedAtMs: Date.parse(`${localDate}T23:30:00Z`),
    };
  },
);

// ── Today's routine ─────────────────────────────────────────────────────────
export const MOCK_ROUTINE_BLOCKS: RoutineBlock[] = [
  {
    id: 'rb_morning',
    label: 'No-phone morning',
    kind: 'no_phone',
    startMinute: 7 * 60,
    endMinute: 9 * 60,
    daysOfWeek: EVERY_DAY,
    sortOrder: 0,
    isEnabled: true,
    createdAtMs: todayAtMs(0),
    updatedAtMs: todayAtMs(0),
  },
  {
    id: 'rb_deep_am',
    label: 'Deep work',
    kind: 'focus',
    startMinute: 10 * 60,
    endMinute: 12 * 60,
    daysOfWeek: WEEKDAYS_ONLY,
    sortOrder: 1,
    isEnabled: true,
    createdAtMs: todayAtMs(0),
    updatedAtMs: todayAtMs(0),
  },
  {
    id: 'rb_deep_pm',
    label: 'Deep work',
    kind: 'focus',
    startMinute: 14 * 60,
    endMinute: 16 * 60,
    daysOfWeek: WEEKDAYS_ONLY,
    sortOrder: 2,
    isEnabled: true,
    createdAtMs: todayAtMs(0),
    updatedAtMs: todayAtMs(0),
  },
  {
    id: 'rb_wind_down',
    label: 'Wind down',
    kind: 'wind_down',
    startMinute: 21 * 60 + 40,
    endMinute: 23 * 60,
    daysOfWeek: EVERY_DAY,
    sortOrder: 3,
    isEnabled: true,
    createdAtMs: todayAtMs(0),
    updatedAtMs: todayAtMs(0),
  },
];

/** Morning window held; the rest of the day is still open. */
export const MOCK_ROUTINE_COMPLETIONS: RoutineCompletion[] = [
  {
    localDate: MOCK_TODAY,
    blockId: 'rb_morning',
    status: 'done',
    completedAtMs: todayAtMs(9 * 60),
    updatedAtMs: todayAtMs(9 * 60),
  },
];

// ── Blocked-app open attempts (count only — Apple gives opaque tokens) ──────
export const MOCK_BLOCK_ATTEMPTS: BlockAttemptDay = {
  localDate: MOCK_TODAY,
  attemptCount: 3,
  lastAttemptAtMs: todayAtMs(10 * 60 + 41),
  updatedAtMs: todayAtMs(10 * 60 + 41),
};

// ── Focus / soundwave listening time today ──────────────────────────────────
export const MOCK_FOCUS_TODAY: FocusDurationDay = {
  localDate: MOCK_TODAY,
  totalMs: 50 * MINUTE_MS,
  sessionCount: 2,
};

/** No check-in yet today — the Journal tile should invite one. */
export const MOCK_LATEST_JOURNAL: JournalEntry | null = null;
