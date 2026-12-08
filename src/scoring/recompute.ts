/**
 * Collect → score → store.
 *
 * The stored breakdown is the point of this file. A score without its inputs
 * is a number the user has to take on trust; with them, the app can always
 * answer "why is it 61?" — and a score computed by an older version of the
 * formula stays readable, because the weights that produced it were saved
 * with it.
 *
 * NOTHING CALLS THIS YET. Deciding when to recompute — on launch, at day
 * rollover, after a check-in — is a wiring decision, and is the next step.
 */
import type { DataLayer } from '../data';
import type { FocusScoreBreakdown } from '../data/models';
import { addLocalDays, compareLocalDates } from '../data/time/localDay';
import type { LocalDate } from '../data/time/localDay';
import {
  collectFocusScoreInputs,
  loadActivityWindow,
  type ActivityWindow,
} from './collectInputs';
import {
  FOCUS_PRACTICE_WINDOW_DAYS,
  WARM_UP_WINDOW_DAYS,
  scoreDay,
  type FocusScoreResult,
} from './focusScore';

/** Far enough back to satisfy every lookback the inputs depend on. */
const LOOKBACK_DAYS = Math.max(WARM_UP_WINDOW_DAYS, FOCUS_PRACTICE_WINDOW_DAYS);

/** Shapes a result for storage, keeping the legacy top-level input fields. */
export function toBreakdown(result: FocusScoreResult): FocusScoreBreakdown {
  const by = (id: string) =>
    result.contributions.find(contribution => contribution.id === id);

  const routine = by('routineAdherence');
  const focus = by('focusTime');
  const journalFocus = by('journalFocus');
  const journalUrges = by('journalUrges');
  const blocked = by('blockedAttempts');

  return {
    // 0–1 share, as the field has always meant.
    ...(routine?.subScore !== null && routine?.subScore !== undefined
      ? { routineAdherence: routine.subScore }
      : {}),
    ...(focus?.rawValue !== null && focus?.rawValue !== undefined
      ? { focusMinutes: focus.rawValue }
      : {}),
    journalFocusRating: journalFocus?.rawValue ?? null,
    journalUrgeIntensity: journalUrges?.rawValue ?? null,
    ...(blocked?.rawValue !== null && blocked?.rawValue !== undefined
      ? { blockedAttempts: blocked.rawValue }
      : {}),
    rawValue: result.rawValue,
    warmUpFactor: result.warmUpFactor,
    breadthFactor: result.breadthFactor,
    confidence: result.confidence,
    daysOfData: result.daysOfData,
    version: result.version,
    contributions: result.contributions.map(contribution => ({
      ...contribution,
    })),
  };
}

export type RecomputeOutcome = {
  /** Days that were scored and saved, ascending. */
  scored: FocusScoreResult[];
  /**
   * Days deliberately left without a score — no routine scheduled and nothing
   * recorded. Any score previously stored for such a day is removed, so a day
   * whose only input was later deleted does not keep a stale score.
   */
  cleared: LocalDate[];
};

/** Recomputes one local day. Defaults to today. */
export async function recomputeFocusScore(
  data: DataLayer,
  localDate: LocalDate = data.today(),
): Promise<FocusScoreResult | null> {
  const outcome = await recomputeFocusScores(data, {
    from: localDate,
    to: localDate,
  });
  return outcome.scored[0] ?? null;
}

/**
 * Recomputes an inclusive range of local days, oldest first.
 *
 * One window scan covers the whole range plus the warm-up lookback, so the
 * cost is a handful of range queries rather than a scan per day.
 */
export async function recomputeFocusScores(
  data: DataLayer,
  range: { from: LocalDate; to: LocalDate },
): Promise<RecomputeOutcome> {
  const { from, to } = range;
  if (compareLocalDates(from, to) > 0) {
    throw new RangeError(`from (${from}) is after to (${to})`);
  }

  const window: ActivityWindow = await loadActivityWindow(
    data,
    addLocalDays(from, -(LOOKBACK_DAYS - 1)),
    to,
  );

  const outcome: RecomputeOutcome = { scored: [], cleared: [] };

  for (
    let day = from;
    compareLocalDates(day, to) <= 0;
    day = addLocalDays(day, 1)
  ) {
    const inputs = await collectFocusScoreInputs(data, day, window);
    const result = scoreDay(inputs);

    if (!result) {
      // Not a low score — no score. Remove any stale one.
      await data.focusScores.delete(day);
      outcome.cleared.push(day);
      continue;
    }

    await data.focusScores.save({
      localDate: day,
      score: result.score,
      breakdown: toBreakdown(result),
    });
    outcome.scored.push(result);
  }

  return outcome;
}

/**
 * Recomputes the trailing `days` days ending today — the shape a launch-time
 * or day-rollover refresh will want.
 */
export async function recomputeRecentFocusScores(
  data: DataLayer,
  days = 7,
): Promise<RecomputeOutcome> {
  if (!Number.isInteger(days) || days < 1) {
    throw new RangeError(`days must be a positive integer; got ${days}`);
  }
  const today = data.today();
  return recomputeFocusScores(data, {
    from: addLocalDays(today, -(days - 1)),
    to: today,
  });
}
