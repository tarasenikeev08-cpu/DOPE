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
 *   present      A value is known — INCLUDING a real zero. Automatically
 *                logged inputs are like this: no focus session recorded means
 *                no focus session happened, which is information, not a gap.
 *   absent       The input could have had a value and genuinely does not. A
 *                self-report nobody filled in; routine adherence on a day with
 *                no blocks scheduled. Dropped from the average.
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
 * CONFIDENCE: two hedges, for two different kinds of ignorance
 * ══════════════════════════════════════════════════════════════════════════
 * Re-normalising answers "what do we do with a missing input", but on its own
 * it is over-confident: with one input known and maxed, the weighted mean is
 * 100, so an hour of soundwaves and nothing else would read as a perfect day.
 * So the distance from 50 is scaled by how much is actually known.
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
 * you actually did, we report in full; when all we have is one optional
 * feature, we hedge. It is a principled line rather than a tuned constant.
 *
 * Note what this deliberately does NOT do: a user who keeps their routine but
 * never journals reaches breadth 1.0 and is reported at full strength. Skipping
 * the journal is not punished — it simply shifts the weight onto behaviour.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * DAYS THAT ARE NOT SCORED AT ALL
 * ══════════════════════════════════════════════════════════════════════════
 * A day with no routine scheduled and nothing recorded gets no score, rather
 * than a low one. Not opening the app is not a behavioural signal. But a day
 * with blocks SCHEDULED and nothing ticked is scored, and scores badly: the
 * routine is a commitment the user made in advance, and not keeping it is
 * exactly what this index is supposed to notice.
 */
import type { LocalDate } from '../data/time/localDay';

/** Bump when the formula changes, so stored scores stay interpretable. */
export const FOCUS_SCORE_VERSION = 1;

/** The neutral value an un-warmed-up score is pulled toward. */
export const BASELINE_SCORE = 50;

/** Days of data at which the warm-up hedge is complete. */
export const WARM_UP_DAYS = 7;

/**
 * Share of total weight that must be present for a day to be reported at full
 * strength. Set to the combined weight of the two objective inputs — see
 * CONFIDENCE above for why that is the right line.
 */
export const BREADTH_FULL_WEIGHT = 0.65;

/** How far back `daysOfData` looks. */
export const WARM_UP_WINDOW_DAYS = 30;

/**
 * Minutes of focus audio that count as a full day's practice. An hour is a
 * solid daily session, and capping there means leaving a track running all
 * afternoon cannot buy a better score than deliberately using it.
 */
export const FOCUS_MINUTES_FOR_FULL_CREDIT = 60;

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
   * 0.25 — also objective, logged by the player rather than claimed, but it
   * measures one optional feature rather than the shape of the whole day, so
   * it sits below adherence.
   */
  focusTime: 0.25,
  /**
   * 0.15 — the closest thing to a direct reading of the thing being indexed,
   * and the largest of the self-reports for that reason. Capped low because it
   * is a single tap on a five-point scale.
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

/** Journal rating bounds, matching the scales the Journal screen offers. */
const JOURNAL_FOCUS_MIN = 1;
const JOURNAL_FOCUS_MAX = 5;
const JOURNAL_URGES_MIN = 0;
const JOURNAL_URGES_MAX = 5;

export type FocusScoreInputs = {
  localDate: LocalDate;
  /** Enabled blocks scheduled for this weekday. 0 means no routine applies. */
  scheduledBlocks: number;
  /** Of those scheduled blocks, how many are marked done. */
  completedBlocks: number;
  /** Focus/soundwave milliseconds logged for the day. 0 is a real zero. */
  focusMs: number;
  /** 1–5, or null when the user did not report it. */
  journalFocusRating: number | null;
  /** 0–5, or null when the user did not report it. */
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
  /** Integer 0–100, warm-up applied. What the user sees. */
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
  subScore: number | null;
  note?: string;
};

/**
 * Whether a day gets a score at all. See "DAYS THAT ARE NOT SCORED" above.
 */
export function isScoredDay(inputs: FocusScoreInputs): boolean {
  return (
    inputs.scheduledBlocks > 0 ||
    inputs.completedBlocks > 0 ||
    inputs.focusMs > 0 ||
    inputs.journalFocusRating !== null ||
    inputs.journalUrgeIntensity !== null ||
    (BLOCKED_ATTEMPTS_AVAILABLE && inputs.blockedAttempts !== null)
  );
}

function candidates(inputs: FocusScoreInputs): Candidate[] {
  const scheduled = Math.max(0, Math.trunc(inputs.scheduledBlocks));
  const completed = Math.max(0, Math.trunc(inputs.completedBlocks));
  const focusMinutes = Math.max(0, inputs.focusMs) / 60_000;

  return [
    scheduled > 0
      ? {
          id: 'routineAdherence',
          state: 'present',
          // Clamped: a block ticked and later removed from the routine can
          // leave more completions than there are scheduled blocks.
          rawValue: clamp(completed / scheduled, 0, 1),
          subScore: clamp(completed / scheduled, 0, 1),
        }
      : {
          id: 'routineAdherence',
          state: 'absent',
          rawValue: null,
          subScore: null,
          note: 'No routine blocks scheduled for this day',
        },

    {
      id: 'focusTime',
      state: 'present',
      rawValue: Math.round(focusMinutes * 10) / 10,
      subScore: clamp(focusMinutes / FOCUS_MINUTES_FOR_FULL_CREDIT, 0, 1),
    },

    inputs.journalFocusRating !== null
      ? {
          id: 'journalFocus',
          state: 'present',
          rawValue: inputs.journalFocusRating,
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
          note: 'App blocking is not set up yet, so this is not counted',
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
 * Scores one local day. Returns null for a day that should not be scored,
 * which the caller stores as nothing at all rather than as a low score.
 */
export function scoreDay(inputs: FocusScoreInputs): FocusScoreResult | null {
  if (!isScoredDay(inputs)) {
    return null;
  }

  const parts = candidates(inputs);
  const presentWeight = parts
    .filter(part => part.state === 'present')
    .reduce((total, part) => total + WEIGHTS[part.id], 0);

  // Defensive: isScoredDay guarantees at least one present component today,
  // but a future weight set could in principle leave this at zero.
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
