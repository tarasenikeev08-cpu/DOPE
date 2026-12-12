/**
 * What your days looked like around each practice — and the rules that keep
 * that sentence from quietly becoming "what each practice did to you".
 *
 * ══════════════════════════════════════════════════════════════════════════
 * THE MINIMUM: 5 KEPT DAYS AND 5 OTHER DAYS
 * ══════════════════════════════════════════════════════════════════════════
 * Below that, nothing is shown but a count of how far off it is.
 *
 * Five, and why not fewer:
 *  · The Focus Score moves several points day to day on identical behaviour —
 *    a missed check-in alone re-weights it. With three days a single unusual
 *    one shifts the mean by more than that ordinary spread, so the comparison
 *    would be reporting noise.
 *  · "Three days of push-ups raised your focus" is the exact claim this
 *    feature exists not to make. A threshold of three would permit it.
 *
 * Five, and why not more:
 *  · It has to be reachable. A daily two-minute habit hits five in five days;
 *    ten would mean a fortnight before the feature says anything, and a user
 *    who never sees it stops logging.
 *  · BOTH sides need five, so the real cost is ten settled scored days, which
 *    with the score's own seven-day warm-up means roughly a fortnight of use
 *    before any comparison appears at all. That is already a conservative
 *    floor; doubling it buys little and costs the feature.
 *
 * This is a legibility threshold, not a statistical one. Five days does not
 * make a result reliable — nothing available here would. It is the point
 * below which the numbers are obviously meaningless rather than merely
 * uncertain, and the copy never stops saying so.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * DESCRIBE, NEVER ATTRIBUTE
 * ══════════════════════════════════════════════════════════════════════════
 * Every string this module produces reports what the days looked like. None
 * says a practice caused, raised, improved, boosted or affected anything, and
 * none expresses a change as a percentage. A test asserts the whole vocabulary
 * stays out — see practiceReviewCopy.test.ts.
 *
 * Direction IS reported ("higher on the days you kept it") because that is a
 * fact about two averages. What is withheld is the inference from it.
 */
import type {
  ActivityOverlap,
  ActivityScoreSplit,
  AdoptionWindowScores,
} from '../../data/repositories/activityAnalysisRepository';
import type { ActivityAdoption, ActivityTier } from '../../data/models';
import { findActivity } from '../../activities';

/** Kept days needed before a comparison is shown. See the header. */
export const MIN_KEPT_DAYS = 5;
/** Other scored days needed. Both sides, so ten settled days in total. */
export const MIN_OTHER_DAYS = 5;
/** Days after a span that count as its aftereffect window. */
export const AFTER_WINDOW_DAYS = 7;
/** Days needed on each side of a span before during/after is shown. */
export const MIN_SPAN_DAYS = 3;

export type ComparisonState =
  | 'no_logs'
  | 'too_few_kept'
  | 'too_few_other'
  | 'ready';

export type OverlapNote = {
  activityId: string;
  name: string;
  sharedDays: number;
};

/** A multi-day run's span against the days that followed it. */
export type SpanReview = {
  adoptionId: string;
  startedOn: string;
  endsOn: string;
  duringDays: number;
  duringAverage: number | null;
  afterDays: number;
  afterAverage: number | null;
  /** False until both sides have MIN_SPAN_DAYS settled days. */
  hasEnough: boolean;
};

export type PracticeReviewRow = {
  activityId: string;
  name: string;
  tier: ActivityTier;
  state: ComparisonState;
  keptDays: number;
  otherDays: number;
  keptAverage: number | null;
  otherAverage: number | null;
  /**
   * Whole points between the two averages. Non-directional by name: it is a
   * distance between two numbers, not an amount of improvement.
   */
  pointsApart: number | null;
  /** Which group of days averaged higher. A fact about the averages. */
  higherSide: 'kept' | 'other' | 'level' | null;
  /** How many more of each kind of day before a comparison appears. */
  keptDaysNeeded: number;
  otherDaysNeeded: number;
  /** Other practices kept on the same days. Normally non-empty. */
  overlaps: OverlapNote[];
  /** Present only for multi-day runs that have finished. */
  spans: SpanReview[];
};

export type PracticeReviewModel = {
  rows: PracticeReviewRow[];
  /** Rows that cleared the threshold. */
  readyCount: number;
  /** Practices logged at all. */
  loggedCount: number;
  /** Settled scored days in the window — the denominator for everything. */
  settledDays: number;
  rangeDays: number;
};

export type PracticeReviewInput = {
  splits: ActivityScoreSplit[];
  overlaps: ActivityOverlap[];
  adoptions: ActivityAdoption[];
  spanScores: Record<string, AdoptionWindowScores | null>;
  settledDays: number;
  rangeDays: number;
};

function nameOf(activityId: string): string {
  return findActivity(activityId)?.name ?? activityId;
}

function round(value: number | null): number | null {
  return value === null ? null : Math.round(value);
}

function stateOf(split: ActivityScoreSplit): ComparisonState {
  if (split.withDays === 0) {
    return 'no_logs';
  }
  if (split.withDays < MIN_KEPT_DAYS) {
    return 'too_few_kept';
  }
  if (split.withoutDays < MIN_OTHER_DAYS) {
    return 'too_few_other';
  }
  return 'ready';
}

export function derivePracticeReview(
  input: PracticeReviewInput,
): PracticeReviewModel {
  const overlapsBy = new Map<string, OverlapNote[]>();
  for (const overlap of input.overlaps) {
    const list = overlapsBy.get(overlap.activityId) ?? [];
    list.push({
      activityId: overlap.otherActivityId,
      name: nameOf(overlap.otherActivityId),
      sharedDays: overlap.sharedDays,
    });
    overlapsBy.set(overlap.activityId, list);
  }

  const spansBy = new Map<string, SpanReview[]>();
  for (const adoption of input.adoptions) {
    if (adoption.tier !== 'multi_day' || adoption.endsOn === null) {
      continue;
    }
    const scores = input.spanScores[adoption.id];
    if (!scores) {
      continue;
    }
    const list = spansBy.get(adoption.activityId) ?? [];
    list.push({
      adoptionId: adoption.id,
      startedOn: adoption.startedOn,
      endsOn: adoption.endsOn,
      duringDays: scores.duringDays,
      duringAverage: round(scores.duringAverage),
      afterDays: scores.afterDays,
      afterAverage: round(scores.afterAverage),
      hasEnough:
        scores.duringDays >= MIN_SPAN_DAYS && scores.afterDays >= MIN_SPAN_DAYS,
    });
    spansBy.set(adoption.activityId, list);
  }

  const rows: PracticeReviewRow[] = input.splits.map(split => {
    const state = stateOf(split);
    const keptAverage = round(split.withAverage);
    const otherAverage = round(split.withoutAverage);

    const ready =
      state === 'ready' && keptAverage !== null && otherAverage !== null;

    return {
      activityId: split.activityId,
      name: nameOf(split.activityId),
      tier: split.tier,
      state,
      keptDays: split.withDays,
      otherDays: split.withoutDays,
      // The averages are withheld entirely below the threshold rather than
      // shown greyed out: a number on screen gets read, however it is styled.
      keptAverage: ready ? keptAverage : null,
      otherAverage: ready ? otherAverage : null,
      pointsApart: ready ? Math.abs(keptAverage! - otherAverage!) : null,
      higherSide: ready
        ? keptAverage! > otherAverage!
          ? 'kept'
          : keptAverage! < otherAverage!
          ? 'other'
          : 'level'
        : null,
      keptDaysNeeded: Math.max(0, MIN_KEPT_DAYS - split.withDays),
      otherDaysNeeded: Math.max(0, MIN_OTHER_DAYS - split.withoutDays),
      overlaps: overlapsBy.get(split.activityId) ?? [],
      spans: spansBy.get(split.activityId) ?? [],
    };
  });

  return {
    rows,
    readyCount: rows.filter(row => row.state === 'ready').length,
    loggedCount: rows.length,
    settledDays: input.settledDays,
    rangeDays: input.rangeDays,
  };
}

// ── Copy ───────────────────────────────────────────────────────────────────
// Kept here rather than in the component so the whole user-facing vocabulary
// sits in one place and can be asserted over as data.

/** The line under a ready comparison. Describes the days, nothing else. */
export function comparisonSentence(row: PracticeReviewRow): string {
  if (row.keptAverage === null || row.otherAverage === null) {
    return '';
  }
  return (
    `Your score averaged ${row.keptAverage} on the ${row.keptDays} days you ` +
    `kept this, and ${row.otherAverage} on the other ${row.otherDays} scored days.`
  );
}

/** How far off the threshold a practice is. */
export function waitingSentence(row: PracticeReviewRow): string {
  if (row.state === 'too_few_kept') {
    const needed = row.keptDaysNeeded;
    return (
      `Logged on ${row.keptDays} ${
        row.keptDays === 1 ? 'day' : 'days'
      } so far. ` +
      `${needed} more and there will be enough to put side by side.`
    );
  }
  if (row.state === 'too_few_other') {
    return (
      `Logged on ${row.keptDays} days, but only ${row.otherDays} other scored ` +
      `${row.otherDays === 1 ? 'day' : 'days'} to set them against. ` +
      'A comparison needs days of both kinds.'
    );
  }
  return 'No days logged yet.';
}

/** The standing caveat. Shown with every comparison, never suppressed. */
export const STANDING_CAVEAT =
  'This describes your days, not what caused what. One person over a few ' +
  'days, with everything else in life still changing, cannot show that a ' +
  'practice is responsible for a difference.';

/** The overlap note, when other practices ran on the same days. */
export function overlapSentence(row: PracticeReviewRow): string | null {
  if (row.overlaps.length === 0) {
    return null;
  }
  const names = row.overlaps.map(overlap => overlap.name);
  const list =
    names.length === 1
      ? names[0]
      : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

  return (
    `You were also keeping ${list} on some of these days, so the difference ` +
    'cannot be put down to either one.'
  );
}

/** The during/after line for a finished span. */
export function spanSentence(span: SpanReview): string {
  if (!span.hasEnough) {
    return (
      `Too few scored days around this run to set the period and the days ` +
      `after it side by side.`
    );
  }
  return (
    `Across the ${span.duringDays} scored days of the run your score averaged ` +
    `${span.duringAverage}, and ${span.afterAverage} across the ` +
    `${span.afterDays} scored days after it.`
  );
}
