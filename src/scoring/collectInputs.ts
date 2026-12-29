/**
 * Reads the persistence layer and assembles the inputs for one local day.
 *
 * Kept separate from the formula so the formula stays a pure function of its
 * inputs: every weight and every edge case in focusScore.ts can be tested
 * without a database, and this file is where the only I/O lives.
 *
 * ON RECOMPUTING OLD DAYS: the app does not keep a history of routine
 * configuration, so adherence for a past day is judged against the routine as
 * it stands now. The worst version of that — scoring January against a routine
 * created in March — is prevented by treating adherence as ABSENT for any day
 * before the earliest block was created. Editing an existing block's schedule
 * does still change how its past days score. The intended usage is therefore
 * to score each day at the time, with backfill as a convenience rather than
 * the normal path.
 *
 * The caller must load the window far enough back to cover BOTH lookbacks —
 * warm-up (30 days) and focus practice (14) — since each day's inputs are read
 * from the one shared scan. `recompute.ts` uses the larger of the two.
 */
import type { DataLayer } from '../data';
import {
  addLocalDays,
  localDateFromMs,
  localDateWeekday,
  localMinuteOfDay,
  type LocalDate,
} from '../data/time/localDay';
import {
  FOCUS_PRACTICE_MIN_DAYS,
  FOCUS_PRACTICE_WINDOW_DAYS,
  WARM_UP_WINDOW_DAYS,
  type FocusScoreInputs,
} from './focusScore';

/**
 * Local days with at least one recorded input, used for the warm-up count.
 *
 * A scheduled routine block deliberately does NOT count: configuring a routine
 * once and never returning is not a day of data, and counting it would warm
 * the score up for a user the app has not actually observed.
 */
export type ActivityWindow = {
  days: ReadonlySet<LocalDate>;
  /**
   * Minutes of focus audio per local day, for days that had any. Used both to
   * decide whether a soundwave practice exists and to work out the user's own
   * typical session, which focus time is then judged against.
   */
  focusMinutesByDay: ReadonlyMap<LocalDate, number>;
  /** Local day the earliest enabled routine block was created, if any. */
  routineStart: LocalDate | null;
};

/* eslint-disable no-bitwise -- weekday sets are an INTEGER bitmask */
function isScheduledOn(daysOfWeek: number, localDate: LocalDate): boolean {
  return (daysOfWeek & (1 << localDateWeekday(localDate))) !== 0;
}
/* eslint-enable no-bitwise */

/**
 * One scan of the window, shared by every day in a batch. Four range queries
 * rather than four per day.
 */
export async function loadActivityWindow(
  data: DataLayer,
  from: LocalDate,
  to: LocalDate,
): Promise<ActivityWindow> {
  const [entries, completions, focusTotals, attempts, blocks] =
    await Promise.all([
      data.journal.getRange(from, to),
      data.routine.getCompletionsRange(from, to),
      data.focusSessions.totalsByDate(from, to),
      data.blockAttempts.getRange(from, to),
      data.routine.listBlocks(),
    ]);

  const days = new Set<LocalDate>();
  const focusMinutesByDay = new Map<LocalDate, number>();
  for (const entry of entries) {
    days.add(entry.localDate);
  }
  for (const completion of completions) {
    days.add(completion.localDate);
  }
  for (const total of focusTotals) {
    if (total.totalMs > 0) {
      days.add(total.localDate);
      focusMinutesByDay.set(total.localDate, total.totalMs / 60_000);
    }
  }
  for (const day of attempts) {
    days.add(day.localDate);
  }

  const earliestCreated = blocks.reduce<number | null>(
    (earliest, block) =>
      earliest === null || block.createdAtMs < earliest
        ? block.createdAtMs
        : earliest,
    null,
  );

  return {
    days,
    focusMinutesByDay,
    routineStart:
      earliestCreated === null
        ? null
        : localDateFromMs(earliestCreated, data.timeZone()),
  };
}

/**
 * Days of data in the trailing warm-up window ending at `localDate`.
 *
 * Counted per day rather than over the whole loaded range: a batch loads one
 * wide window, but each day's warm-up must only see its own 30 days back.
 */
function daysOfDataUpTo(window: ActivityWindow, localDate: LocalDate): number {
  const windowStart = addLocalDays(localDate, -(WARM_UP_WINDOW_DAYS - 1));
  let count = 0;
  for (const day of window.days) {
    if (day >= windowStart && day <= localDate) {
      count += 1;
    }
  }
  return count;
}

/**
 * The user's soundwave practice as of `localDate`: how many session days fall
 * in the trailing practice window, and the median minutes of those days.
 *
 * The median rather than the mean, so one unusually long afternoon does not
 * raise the bar the user is then judged against for the rest of the fortnight.
 */
export function readFocusPractice(
  window: ActivityWindow,
  localDate: LocalDate,
): { hasFocusPractice: boolean; typicalFocusMinutes: number | null } {
  const windowStart = addLocalDays(
    localDate,
    -(FOCUS_PRACTICE_WINDOW_DAYS - 1),
  );

  const minutes: number[] = [];
  for (const [day, dayMinutes] of window.focusMinutesByDay) {
    if (day >= windowStart && day <= localDate && dayMinutes > 0) {
      minutes.push(dayMinutes);
    }
  }

  if (minutes.length < FOCUS_PRACTICE_MIN_DAYS) {
    return { hasFocusPractice: false, typicalFocusMinutes: null };
  }

  minutes.sort((a, b) => a - b);
  const middle = Math.floor(minutes.length / 2);
  const median =
    minutes.length % 2 === 0
      ? (minutes[middle - 1] + minutes[middle]) / 2
      : minutes[middle];

  return {
    hasFocusPractice: true,
    typicalFocusMinutes: Math.round(median * 10) / 10,
  };
}

export async function collectFocusScoreInputs(
  data: DataLayer,
  localDate: LocalDate,
  window: ActivityWindow,
): Promise<FocusScoreInputs> {
  const [blocks, completions, focusMs, entry, attempts] = await Promise.all([
    data.routine.listBlocks(),
    data.routine.getCompletions(localDate),
    data.focusSessions.totalMsForDate(localDate),
    data.journal.getByDate(localDate),
    data.blockAttempts.getByDate(localDate),
  ]);

  // Blocks that existed by this day and were scheduled on its weekday. Doing
  // the weekday match here rather than with listBlocksForDate lets one block
  // list serve a whole batch, and lets the creation cutoff apply.
  const scheduled =
    window.routineStart !== null && localDate >= window.routineStart
      ? blocks.filter(
          block =>
            isScheduledOn(block.daysOfWeek, localDate) &&
            localDateFromMs(block.createdAtMs, data.timeZone()) <= localDate,
        )
      : [];

  // Today is judged only on what has come due. A block the user has already
  // marked is settled whatever the clock says.
  const isDayOver = localDate < data.today();
  const nowMinute = localMinuteOfDay(data.nowMs(), data.timeZone());
  const markedIds = new Set(completions.map(completion => completion.blockId));
  const due = isDayOver
    ? scheduled
    : scheduled.filter(
        block => block.endMinute <= nowMinute || markedIds.has(block.id),
      );

  const scheduledIds = new Set(scheduled.map(block => block.id));
  const completedBlocks = completions.filter(
    completion =>
      completion.status === 'done' && scheduledIds.has(completion.blockId),
  ).length;

  return {
    localDate,
    isDayOver,
    scheduledBlocks: due.length,
    completedBlocks,
    focusMs,
    ...readFocusPractice(window, localDate),
    journalFocusRating: entry?.focusRating ?? null,
    journalUrgeIntensity: entry?.urgeIntensity ?? null,
    blockedAttempts: attempts?.attemptCount ?? null,
    daysOfData: daysOfDataUpTo(window, localDate),
  };
}
