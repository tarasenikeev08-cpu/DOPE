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
 */
import type { DataLayer } from '../data';
import {
  addLocalDays,
  localDateFromMs,
  localDateWeekday,
  type LocalDate,
} from '../data/time/localDay';
import { WARM_UP_WINDOW_DAYS, type FocusScoreInputs } from './focusScore';

/**
 * Local days with at least one recorded input, used for the warm-up count.
 *
 * A scheduled routine block deliberately does NOT count: configuring a routine
 * once and never returning is not a day of data, and counting it would warm
 * the score up for a user the app has not actually observed.
 */
export type ActivityWindow = {
  days: ReadonlySet<LocalDate>;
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
  for (const entry of entries) {
    days.add(entry.localDate);
  }
  for (const completion of completions) {
    days.add(completion.localDate);
  }
  for (const total of focusTotals) {
    if (total.totalMs > 0) {
      days.add(total.localDate);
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

  const scheduledIds = new Set(scheduled.map(block => block.id));
  const completedBlocks = completions.filter(
    completion =>
      completion.status === 'done' && scheduledIds.has(completion.blockId),
  ).length;

  return {
    localDate,
    scheduledBlocks: scheduled.length,
    completedBlocks,
    focusMs,
    journalFocusRating: entry?.focusRating ?? null,
    journalUrgeIntensity: entry?.urgeIntensity ?? null,
    blockedAttempts: attempts?.attemptCount ?? null,
    daysOfData: daysOfDataUpTo(window, localDate),
  };
}
