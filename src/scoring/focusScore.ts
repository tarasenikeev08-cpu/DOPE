/**
 * The Focus Score — a transparent behavioural index, 0–100.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * WHAT THIS NUMBER IS
 * ══════════════════════════════════════════════════════════════════════════
 * A weighted average of things the user did, re-expressed on a 0–100 scale.
 * Nothing more. It does not measure dopamine, attention span, or any clinical
 * quantity, and it is not derived from any validated instrument. Every input
 * is either an action the user took in this app or a rating they typed into
 * it, and every one of them is stored alongside the score so the number can
 * always be taken apart and explained.
 *
 * Mood is deliberately NOT an input. It is collected in the journal and it is
 * the input most likely to make a behavioural index look like a mental-health
 * measurement. Leaving it out keeps the disclaimer honest.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * THE GOVERNING PRINCIPLE: the user's own standard
 * ══════════════════════════════════════════════════════════════════════════
 * Every component asks the same question — did the user meet a standard they
 * themselves set? Routine adherence is the clearest case: they configured the
 * blocks, so the app only has to check whether they did them. The score is
 * therefore an index of self-consistency, not of how much of the app gets
 * used. A feature the user has never adopted contributes nothing, in either
 * direction.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * THE FORMULA
 * ══════════════════════════════════════════════════════════════════════════
 *   1. Each component yields a sub-score in 0–1 and carries a weight.
 *   2. Components with no data are DROPPED and the remaining weights are
 *      re-normalised, so the day's value is a weighted mean over what is
 *      actually known:
 *
 *        rawValue = 100 × Σ(weightᵢ × subᵢ) / Σ(weightᵢ)   over present only
 *
 *   3. The value is pulled toward a neutral 50 in proportion to how much the
 *      app actually knows (see CONFIDENCE):
 *
 *        score = round(50 + (rawValue − 50) × warmUpFactor × breadthFactor)
 *
 * Re-normalising rather than substituting zero is the whole trick for missing
 * data. A skipped journal entry makes the score rest more heavily on the other
 * inputs; it never scores the user as though they had reported the worst
 * possible day.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * THE THREE STATES OF AN INPUT
 * ══════════════════════════════════════════════════════════════════════════
 * The distinction that makes "absent ≠ zero" workable:
 *
 *   present      The user has a standard for this and a value is known —
 *                INCLUDING a real zero, which is how falling short registers.
 *   absent       No standard has been set, or no value was reported. Dropped
 *                from the average, so it moves the score in neither direction.
 *   unavailable  The feature that produces this input does not exist in this
 *                build, so no value could ever be recorded. Dropped from the
 *                average, and distinguished from `absent` so it is obvious in
 *                the breakdown that the app — not the user — is the reason.
 *
 * Blocked-app attempts are `unavailable` today because the Screen Time blocker
 * is not built yet. The flag below, not the data, decides that: if it were
 * driven by the data, a missing row would read as "zero attempts", which is a
 * perfect impulse-control score, and every user would be handed free points
 * for a feature that does not exist. When the blocker ships, flip the flag —
 * the weights re-normalise on their own and no other code changes.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * FOCUS TIME: measured against the user's own practice
 * ══════════════════════════════════════════════════════════════════════════
 * Focus time is the one input with no explicit configuration step, so the
 * standard has to be inferred from behaviour. Two rules do that.
 *
 * ESTABLISHING A PRACTICE. Focus time is `absent` until the user has logged a
 * session on at least 3 distinct days within the trailing 14. Below that it
 * contributes nothing at all, so someone who has never used soundwaves is not
 * scored on them — the earlier behaviour, where every such user silently
 * forfeited a quarter of the weight, made the index partly a measure of
 * feature engagement.
 *   · 3 days separates a practice from trying it once. It is also the smallest
 *     sample a median can be taken from, which the next rule needs.
 *   · Distinct DAYS, not total minutes: one long afternoon is not a practice.
 *   · 14 days is twice the warm-up window — wide enough that a few days off
 *     does not drop someone out, short enough that a practice abandoned a
 *     month ago stops being held against them.
 *
 * THE STANDARD IS THEIR OWN TYPICAL DAY. Once established, the sub-score is
 * today's minutes against the median of their session days in the window:
 *
 *        subScore = min(1, todayMinutes / typicalMinutes)
 *
 * This is what "slipping from your own habit" has to mean if the governing
 * principle is to hold. It also removes a perverse incentive that a fixed
 * target would create: measured against a flat 60 minutes, a user whose habit
 * is 15 minutes a day would score worse for having started than for never
 * having touched the feature at all. Measured against themselves, they score
 * full marks for keeping to their own practice, and only fall when they drop
 * below it.
 *
 * The median is clamped to 10–60 minutes. The floor stops a one-minute tap
 * from becoming a standard that is trivially met; the ceiling means the app
 * never asks for more than an hour, however much the user does.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * CONFIDENCE: two hedges, for two different kinds of ignorance
 * ══════════════════════════════════════════════════════════════════════════
 * Re-normalising answers "what do we do with a missing input", but on its own
 * it is over-confident: with one input known and maxed, the weighted mean is
 * 100, so a single perfect signal would read as a flawless day. So the
 * distance from 50 is scaled by how much is actually known.
 *
 * WARM-UP — too few DAYS (cold start):
 *
 *        warmUpFactor = min(1, daysOfData / 7)
 *
 * `daysOfData` counts distinct local days with any recorded input in the 30
 * days up to and including the scored day. One day cannot describe a habit, so
 * on day one a flawless day reads 57 and a blank one 43 — deliberately
 * uninformative, because on day one we genuinely do not know. By day seven the
 * warm-up is complete.
 *
 * The window is trailing, so a user returning after a month away warms up
 * again rather than inheriting a confident score from a different season of
 * their life.
 *
 * BREADTH — too few SIGNALS on the day:
 *
 *        breadthFactor = min(1, presentWeight / 0.65)
 *
 * 0.65 is exactly the combined weight of the two objective inputs, routine
 * adherence and focus time. The threshold therefore says: once we can see what
 * you actually did, we report in full. A user who keeps a routine and has a
 * soundwave practice reaches full strength without ever journaling.
 *
 * This is a statement about information, not a penalty, and the proof is that
 * it is symmetric: with one signal known, a flawless day reads 81 and a lost
 * one 19. It pulls bad days up by exactly as much as it pulls good days down.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * TODAY: a day is not failed before it happens
 * ══════════════════════════════════════════════════════════════════════════
 * While a day is still going, only what has come due is counted:
 *
 *   · A routine block counts once its end time has passed, or as soon as the
 *     user has marked it either way.
 *   · Focus time counts once there is some.
 *
 * When the day ends everything counts, so a finished day scores the same as it
 * always did. Without this, a steady 80 read as 0 at seven in the morning:
 * every unticked block and unplayed session was already a failure.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * DAYS THAT ARE NOT SCORED AT ALL
 * ══════════════════════════════════════════════════════════════════════════
 * A day where no component is present gets no score, rather than a low one.
 * Not opening the app is not a behavioural signal, and neither is a first
 * soundwave session from a user with no practice yet, and neither is a morning
 * on which nothing has come due. But a day whose blocks have PASSED with
 * nothing ticked is scored, and scores badly: the routine is a
 * commitment the user made in advance, and not keeping it is exactly what this
 * index is supposed to notice.
 */
import type { LocalDate } from '../data/time/localDay';

/** Bump when the formula changes, so stored scores stay interpretable. */
export const FOCUS_SCORE_VERSION = 4;

/** The neutral value an un-hedged score is pulled toward. */
export const BASELINE_SCORE = 50;

/** Days of data at which the warm-up hedge is complete. */
export const WARM_UP_DAYS = 7;

/** How far back `daysOfData` looks. */
export const WARM_UP_WINDOW_DAYS = 30;

/**
 * Share of total weight that must be present for a day to be reported at full
 * strength. Set to the combined weight of the two objective inputs — see
 * CONFIDENCE above for why that is the right line.
 */
export const BREADTH_FULL_WEIGHT = 0.65;

/** Trailing window used to decide whether a soundwave practice exists. */
export const FOCUS_PRACTICE_WINDOW_DAYS = 14;

/** Distinct session days within that window that establish a practice. */
export const FOCUS_PRACTICE_MIN_DAYS = 3;

/** Floor on the user's own typical session, so a one-minute tap is not a standard. */
export const FOCUS_TYPICAL_MIN_MINUTES = 10;

/** Ceiling on it: the app never asks for more than an hour a day. */
export const FOCUS_TYPICAL_MAX_MINUTES = 60;

/**
 * Attempts to open a blocked app that count as a fully lost day. Twenty is a
 * reflex-level number; the cap keeps one bad evening from zeroing the
 * component outright.
 */
export const BLOCKED_ATTEMPTS_FOR_ZERO = 20;

/**
 * Whether this build can record blocked-app attempts at all. False until the
 * native Screen Time blocker exists — see the doc block above for why this is
 * a build flag and not a check on the data.
 */
export const BLOCKED_ATTEMPTS_AVAILABLE = false;

export type FocusScoreComponentId =
  | 'routineAdherence'
  | 'focusTime'
  | 'journalFocus'
  | 'journalUrges'
  | 'blockedAttempts';

export type ComponentState = 'present' | 'absent' | 'unavailable';

/**
 * WEIGHTS, and why each is what it is. They sum to 1.
 *
 * Objective behaviour carries 0.65 of the total and self-report 0.25, because
 * what the user did is harder to fool than what they say, and a rating typed
 * in a bad mood should not swing the number more than a kept commitment.
 */
export const WEIGHTS: Record<FocusScoreComponentId, number> = {
  /**
   * 0.40 — the strongest signal. The user decided in advance what their day
   * should look like, and then either did it or did not. It is objective, not
   * self-reported, and it cannot be earned by merely opening the app.
   */
  routineAdherence: 0.4,
  /**
   * 0.25 — also objective, logged by the player rather than claimed, and now
   * measured against the user's own practice. It sits below adherence because
   * the standard is inferred from behaviour rather than stated outright, and
   * because it covers one part of the day rather than its shape.
   */
  focusTime: 0.25,
  /**
   * 0.15 — the closest thing to a direct reading of the thing being indexed,
   * and the largest of the self-reports for that reason. Capped low because it
   * is one quick rating on a slider.
   */
  journalFocus: 0.15,
  /**
   * 0.10 — real pressure, reported honestly, but a noisier signal than focus:
   * strong urges that the user resisted all day are not the same as a lost
   * day, and this input cannot tell those apart.
   */
  journalUrges: 0.1,
  /**
   * 0.10 — a direct impulse signal, held low on purpose. The count depends on
   * how much the user chose to block, so a light configuration produces few
   * attempts without meaning better focus, and the number cannot distinguish a
   * deliberate unlock from a reflex.
   */
  blockedAttempts: 0.1,
};

const LABELS: Record<FocusScoreComponentId, string> = {
  routineAdherence: 'Routine kept',
  focusTime: 'Focus time',
  journalFocus: 'Reported focus',
  journalUrges: 'Reported urges',
  blockedAttempts: 'Blocked-app opens',
};

const DIRECTIONS: Record<FocusScoreComponentId, 'up' | 'down'> = {
  routineAdherence: 'up',
  focusTime: 'up',
  journalFocus: 'up',
  journalUrges: 'down',
  blockedAttempts: 'down',
};

/**
 * Journal rating bounds, matching the scales the Journal screen offers.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * 1–10 DOES NOT GIVE SELF-REPORT MORE INFLUENCE
 * ══════════════════════════════════════════════════════════════════════════
 * It is worth being exact about this, because a wider scale LOOKS like more
 * weight and is not.
 *
 * `normaliseRating` maps whatever bounds it is given onto 0–1. The sub-score a
 * journal rating can contribute therefore still spans exactly 0 to 1, and the
 * weights are untouched: journalFocus 0.15 and journalUrges 0.10, 0.25 of the
 * total between them, the same before and after. The best possible day of
 * self-report and the worst possible day move the final number by exactly as
 * much as they did on the five-point scale.
 *
 * What changed is RESOLUTION. There were four intervals, now there are nine,
 * so one step moves a sub-score by 1/9 (0.111) instead of 1/4 (0.25) — each
 * individual answer is LESS decisive, not more. On a day with routine and
 * focus time also present, a one-step change in reported focus moves the total
 * by about 2 points where it used to move it by nearly 5.
 *
 * Two honest caveats, neither of them a weight change:
 *
 *  · THE MIDPOINT IS NO LONGER REACHABLE. On 1–5 the middle was 3, which
 *    normalises to exactly 0.5. On 1–10 the middle is 5.5, so the nearest
 *    integers give 4/9 (0.444) and 5/9 (0.556). Nobody can report "exactly
 *    neutral" any more. The asymmetry is under one score point and it applies
 *    to every user equally.
 *
 *  · PEOPLE ANSWER TEN-POINT SCALES DIFFERENTLY. Ratings on a 1–10 scale tend
 *    to cluster above the midpoint in a way they do not on 1–5. If that holds
 *    here, average journal sub-scores will drift upward — not because this
 *    formula gives self-report more say, but because the same person reports
 *    higher numbers. Nothing in the code can detect or correct for that, and
 *    scores from before this release are not comparable with scores after it.
 *    Migration 003 deletes the old entries, so there is no mixed history.
 *
 * URGES NOW START AT 1, NOT 0. Every rating input is the same slider, and a
 * slider has no zero. 1 IS "none" — the screen's anchor label says exactly
 * that, and `urges = 1` yields a sub-score of 1.0, which is what `urges = 0`
 * yielded before. The floor means the same thing; only its name changed.
 */
const JOURNAL_FOCUS_MIN = 1;
const JOURNAL_FOCUS_MAX = 10;
const JOURNAL_URGES_MIN = 1;
const JOURNAL_URGES_MAX = 10;

export type FocusScoreInputs = {
  localDate: LocalDate;
  /** False only for today. An unfinished day is scored on what is due so far. */
  isDayOver: boolean;
  /**
   * Enabled blocks scheduled for this weekday that have come due: all of them
   * once the day is over. 0 means there is nothing to judge.
   */
  scheduledBlocks: number;
  /** Of those scheduled blocks, how many are marked done. */
  completedBlocks: number;
  /** Focus/soundwave milliseconds logged for the day. */
  focusMs: number;
  /**
   * Whether a soundwave practice exists — at least FOCUS_PRACTICE_MIN_DAYS
   * session days in the trailing FOCUS_PRACTICE_WINDOW_DAYS. Until it does,
   * focus time is absent and `focusMs` is not scored at all.
   */
  hasFocusPractice: boolean;
  /**
   * The median minutes of the user's session days in that window, already
   * clamped to FOCUS_TYPICAL_MIN/MAX_MINUTES. Null when no practice exists.
   */
  typicalFocusMinutes: number | null;
  /** 1–10, or null when the user did not report it. */
  journalFocusRating: number | null;
  /** 1–10 where 1 is none, or null when the user did not report it. */
  journalUrgeIntensity: number | null;
  /** Blocked-app opens, or null when unknown. Ignored while unavailable. */
  blockedAttempts: number | null;
  /** Distinct days with any input in the trailing window, including this one. */
  daysOfData: number;
};

export type FocusScoreContribution = {
  id: FocusScoreComponentId;
  /** Short name, for the UI. */
  label: string;
  state: ComponentState;
  direction: 'up' | 'down';
  /** The input as measured — minutes, a rating, a count. Null when not known. */
  rawValue: number | null;
  /**
   * The standard `rawValue` was judged against, when there is one worth
   * showing: scheduled blocks, or the user's typical session minutes.
   */
  comparedTo?: number;
  /** 0–1 normalised value. Null unless present. */
  subScore: number | null;
  /** Configured weight. */
  weight: number;
  /** Weight after dropping what is not present and re-normalising. */
  effectiveWeight: number;
  /** Points out of 100 this component accounts for in `rawValue`. */
  points: number;
  /** Why it is not counted. Present only when it is not. */
  note?: string;
};

export type FocusScoreResult = {
  localDate: LocalDate;
  /** Integer 0–100, hedges applied. What the user sees. */
  score: number;
  /** The weighted mean before any hedging, 0–100. */
  rawValue: number;
  /** 0–1 hedge for too few days of data. */
  warmUpFactor: number;
  /** 0–1 hedge for too few signals on the day. */
  breadthFactor: number;
  /** warmUpFactor × breadthFactor — how far from 50 the score is allowed. */
  confidence: number;
  /** Total weight of the components that were present. */
  presentWeight: number;
  daysOfData: number;
  /** Still inside the 7-day warm-up. */
  isWarmingUp: boolean;
  /** Hedged for any reason, so the number understates the inputs. */
  isProvisional: boolean;
  /** Every component, counted or not. */
  contributions: FocusScoreContribution[];
  version: number;
};

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.min(max, Math.max(min, value));
}

/** Normalises a rating onto 0–1, tolerating values outside the scale. */
function normaliseRating(value: number, min: number, max: number): number {
  return clamp((value - min) / (max - min), 0, 1);
}

type Candidate = {
  id: FocusScoreComponentId;
  state: ComponentState;
  rawValue: number | null;
  comparedTo?: number;
  subScore: number | null;
  note?: string;
};

function candidates(inputs: FocusScoreInputs): Candidate[] {
  const scheduled = Math.max(0, Math.trunc(inputs.scheduledBlocks));
  const completed = Math.max(0, Math.trunc(inputs.completedBlocks));
  // Clamped: a block ticked and later removed from the routine can leave more
  // completions than there are scheduled blocks.
  const adherence = clamp(completed / scheduled, 0, 1);

  const focusMinutes =
    Math.round((Math.max(0, inputs.focusMs) / 60_000) * 10) / 10;
  const typical =
    inputs.typicalFocusMinutes === null
      ? null
      : clamp(
          inputs.typicalFocusMinutes,
          FOCUS_TYPICAL_MIN_MINUTES,
          FOCUS_TYPICAL_MAX_MINUTES,
        );

  return [
    scheduled > 0
      ? {
          id: 'routineAdherence',
          state: 'present',
          rawValue: completed,
          comparedTo: scheduled,
          subScore: adherence,
        }
      : {
          id: 'routineAdherence',
          state: 'absent',
          rawValue: null,
          subScore: null,
          note: inputs.isDayOver
            ? 'No routine blocks scheduled for this day'
            : 'No routine blocks due yet today',
        },

    inputs.hasFocusPractice &&
    typical !== null &&
    (inputs.isDayOver || focusMinutes > 0)
      ? {
          id: 'focusTime',
          state: 'present',
          rawValue: focusMinutes,
          comparedTo: typical,
          subScore: clamp(focusMinutes / typical, 0, 1),
        }
      : {
          id: 'focusTime',
          state: 'absent',
          rawValue: focusMinutes > 0 ? focusMinutes : null,
          subScore: null,
          note:
            inputs.hasFocusPractice && typical !== null
              ? 'No focus time yet today'
              : 'Not enough soundwave sessions yet to have a practice to measure',
        },

    inputs.journalFocusRating !== null
      ? {
          id: 'journalFocus',
          state: 'present',
          rawValue: inputs.journalFocusRating,
          comparedTo: JOURNAL_FOCUS_MAX,
          subScore: normaliseRating(
            inputs.journalFocusRating,
            JOURNAL_FOCUS_MIN,
            JOURNAL_FOCUS_MAX,
          ),
        }
      : {
          id: 'journalFocus',
          state: 'absent',
          rawValue: null,
          subScore: null,
          note: 'No check-in for this day',
        },

    inputs.journalUrgeIntensity !== null
      ? {
          id: 'journalUrges',
          state: 'present',
          rawValue: inputs.journalUrgeIntensity,
          comparedTo: JOURNAL_URGES_MAX,
          subScore:
            1 -
            normaliseRating(
              inputs.journalUrgeIntensity,
              JOURNAL_URGES_MIN,
              JOURNAL_URGES_MAX,
            ),
        }
      : {
          id: 'journalUrges',
          state: 'absent',
          rawValue: null,
          subScore: null,
          note: 'No check-in for this day',
        },

    !BLOCKED_ATTEMPTS_AVAILABLE
      ? {
          id: 'blockedAttempts',
          state: 'unavailable',
          rawValue: null,
          subScore: null,
          note: 'App blocking is not built yet, so this is not counted',
        }
      : inputs.blockedAttempts === null
      ? {
          id: 'blockedAttempts',
          state: 'absent',
          rawValue: null,
          subScore: null,
          note: 'No blocking data for this day',
        }
      : {
          id: 'blockedAttempts',
          state: 'present',
          rawValue: Math.max(0, Math.trunc(inputs.blockedAttempts)),
          comparedTo: BLOCKED_ATTEMPTS_FOR_ZERO,
          subScore:
            1 -
            clamp(
              Math.max(0, inputs.blockedAttempts) / BLOCKED_ATTEMPTS_FOR_ZERO,
              0,
              1,
            ),
        },
  ];
}

/**
 * Whether a day gets a score at all: true exactly when some component is
 * present. See "DAYS THAT ARE NOT SCORED" above.
 */
export function isScoredDay(inputs: FocusScoreInputs): boolean {
  return candidates(inputs).some(part => part.state === 'present');
}

/**
 * Scores one local day. Returns null for a day that should not be scored,
 * which the caller stores as nothing at all rather than as a low score.
 */
export function scoreDay(inputs: FocusScoreInputs): FocusScoreResult | null {
  const parts = candidates(inputs);
  const presentWeight = parts
    .filter(part => part.state === 'present')
    .reduce((total, part) => total + WEIGHTS[part.id], 0);

  if (presentWeight <= 0) {
    return null;
  }

  const contributions: FocusScoreContribution[] = parts.map(part => {
    const weight = WEIGHTS[part.id];
    const effectiveWeight =
      part.state === 'present' ? weight / presentWeight : 0;
    return {
      id: part.id,
      label: LABELS[part.id],
      state: part.state,
      direction: DIRECTIONS[part.id],
      rawValue: part.rawValue,
      ...(part.comparedTo !== undefined ? { comparedTo: part.comparedTo } : {}),
      subScore: part.subScore,
      weight,
      effectiveWeight,
      points: 100 * effectiveWeight * (part.subScore ?? 0),
      ...(part.note ? { note: part.note } : {}),
    };
  });

  const rawValue = clamp(
    contributions.reduce((total, part) => total + part.points, 0),
    0,
    100,
  );

  const daysOfData = clamp(
    Math.trunc(inputs.daysOfData),
    0,
    WARM_UP_WINDOW_DAYS,
  );
  const warmUpFactor = clamp(daysOfData / WARM_UP_DAYS, 0, 1);
  const breadthFactor = clamp(presentWeight / BREADTH_FULL_WEIGHT, 0, 1);
  const confidence = warmUpFactor * breadthFactor;

  const score = clamp(
    Math.round(BASELINE_SCORE + (rawValue - BASELINE_SCORE) * confidence),
    0,
    100,
  );

  const round3 = (value: number) => Math.round(value * 1000) / 1000;

  return {
    localDate: inputs.localDate,
    score,
    rawValue: Math.round(rawValue * 10) / 10,
    warmUpFactor: round3(warmUpFactor),
    breadthFactor: round3(breadthFactor),
    confidence: round3(confidence),
    presentWeight: round3(presentWeight),
    daysOfData,
    isWarmingUp: warmUpFactor < 1,
    isProvisional: confidence < 1,
    contributions,
    version: FOCUS_SCORE_VERSION,
  };
}
