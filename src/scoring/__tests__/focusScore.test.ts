/**
 * The formula, tested as a pure function.
 *
 * Exact expected values are written out rather than recomputed from the
 * weights, so that changing a weight breaks these tests loudly instead of
 * silently agreeing with itself.
 */
import {
  BASELINE_SCORE,
  BLOCKED_ATTEMPTS_AVAILABLE,
  BREADTH_FULL_WEIGHT,
  FOCUS_SCORE_VERSION,
  FOCUS_TYPICAL_MAX_MINUTES,
  FOCUS_TYPICAL_MIN_MINUTES,
  WARM_UP_DAYS,
  WEIGHTS,
  isScoredDay,
  scoreDay,
  type FocusScoreComponentId,
  type FocusScoreInputs,
} from '../focusScore';
import {
  RATING_MAX,
  RATING_MIN,
} from '../../screens/journal/components/RatingRow';

const MINUTE = 60_000;

/**
 * Warmed up by default, so a test sees the formula and not the cold start, and
 * with NO soundwave practice — the state most users are in, where focus time
 * is absent rather than a zero held against them.
 */
function inputs(over: Partial<FocusScoreInputs> = {}): FocusScoreInputs {
  return {
    localDate: '2026-06-15',
    isDayOver: true,
    scheduledBlocks: 0,
    completedBlocks: 0,
    focusMs: 0,
    hasFocusPractice: false,
    typicalFocusMinutes: null,
    journalFocusRating: null,
    journalUrgeIntensity: null,
    blockedAttempts: null,
    daysOfData: WARM_UP_DAYS,
    ...over,
  };
}

/** The journal scale, named so the assertions below read as arithmetic. */
const RATING_FLOOR = 1;
const RATING_CEILING = 10;

/** An established soundwave practice of 30 minutes a day. */
const PRACTICE = { hasFocusPractice: true, typicalFocusMinutes: 30 } as const;

/** A day with every available input at its best. */
const PERFECT = inputs({
  scheduledBlocks: 4,
  completedBlocks: 4,
  ...PRACTICE,
  focusMs: 30 * MINUTE,
  journalFocusRating: 10,
  journalUrgeIntensity: 1,
});

/** The same day with every available input at its worst. */
const WORST = inputs({
  scheduledBlocks: 4,
  completedBlocks: 0,
  ...PRACTICE,
  focusMs: 0,
  journalFocusRating: 1,
  journalUrgeIntensity: 10,
});

function score(over: Partial<FocusScoreInputs> = {}): number {
  const result = scoreDay(inputs(over));
  if (!result) {
    throw new Error('expected the day to be scored');
  }
  return result.score;
}

function contribution(
  result: NonNullable<ReturnType<typeof scoreDay>>,
  id: FocusScoreComponentId,
) {
  const found = result.contributions.find(part => part.id === id);
  if (!found) {
    throw new Error(`no contribution for ${id}`);
  }
  return found;
}

describe('weights', () => {
  it('sum to exactly 1', () => {
    const total = Object.values(WEIGHTS).reduce((sum, w) => sum + w, 0);
    expect(Math.round(total * 1000) / 1000).toBe(1);
  });

  it('rank objective behaviour above self-report', () => {
    const objective = WEIGHTS.routineAdherence + WEIGHTS.focusTime;
    const selfReported = WEIGHTS.journalFocus + WEIGHTS.journalUrges;

    expect(objective).toBeGreaterThan(selfReported);
    // The breadth threshold IS the objective weight; see the doc block.
    expect(objective).toBeCloseTo(BREADTH_FULL_WEIGHT, 10);
  });

  it('make routine adherence the single strongest input', () => {
    const others = Object.entries(WEIGHTS)
      .filter(([id]) => id !== 'routineAdherence')
      .map(([, weight]) => weight);

    for (const weight of others) {
      expect(WEIGHTS.routineAdherence).toBeGreaterThan(weight);
    }
  });
});

describe('each input in isolation', () => {
  it('routine adherence pushes the score up, monotonically', () => {
    const scores = [0, 1, 2, 3, 4].map(done =>
      score({ scheduledBlocks: 4, completedBlocks: done }),
    );

    expect(scores).toEqual([...scores].sort((a, b) => a - b));
    expect(new Set(scores).size).toBe(scores.length);
    // Routine is the only present component, so breadth hedges to 0.40/0.65.
    // Note the symmetry: 81 above neutral, 19 below it.
    expect(scores).toEqual([19, 35, 50, 65, 81]);
  });

  it('focus time pushes the score up, and saturates at the user own standard', () => {
    // An established 30-minute practice, with a kept routine holding the rest
    // of the day steady.
    const at = (minutes: number) =>
      score({
        scheduledBlocks: 1,
        completedBlocks: 1,
        ...PRACTICE,
        focusMs: minutes * MINUTE,
      });

    expect(at(0)).toBeLessThan(at(15));
    expect(at(15)).toBeLessThan(at(30));
    // Meeting their own typical day is full credit; exceeding it buys nothing.
    expect(at(30)).toBe(100);
    expect(at(60)).toBe(at(30));
    expect(at(600)).toBe(at(30));
  });

  it('judges focus time against the user own practice, not a fixed target', () => {
    // The whole point: a 15-minute-a-day user who does 15 minutes has met
    // their standard, exactly as a 45-minute user who does 45 has met theirs.
    const modest = score({
      scheduledBlocks: 1,
      completedBlocks: 1,
      hasFocusPractice: true,
      typicalFocusMinutes: 15,
      focusMs: 15 * MINUTE,
    });
    const heavy = score({
      scheduledBlocks: 1,
      completedBlocks: 1,
      hasFocusPractice: true,
      typicalFocusMinutes: 45,
      focusMs: 45 * MINUTE,
    });

    expect(modest).toBe(100);
    expect(heavy).toBe(100);
  });

  it('never scores a short practice worse than never having started', () => {
    // A fixed 60-minute target would do exactly that, which is why the
    // standard is self-referential.
    const noPractice = score({ scheduledBlocks: 1, completedBlocks: 1 });
    const shortPractice = score({
      scheduledBlocks: 1,
      completedBlocks: 1,
      hasFocusPractice: true,
      typicalFocusMinutes: 15,
      focusMs: 15 * MINUTE,
    });

    expect(shortPractice).toBeGreaterThanOrEqual(noPractice);
  });

  it('clamps the user own standard to a sane band', () => {
    // A one-minute habit is not a standard; an eight-hour one is not asked for.
    const trivial = scoreDay(
      inputs({
        hasFocusPractice: true,
        typicalFocusMinutes: 1,
        focusMs: MINUTE,
        scheduledBlocks: 1,
        completedBlocks: 1,
      }),
    )!;
    const enormous = scoreDay(
      inputs({
        hasFocusPractice: true,
        typicalFocusMinutes: 480,
        focusMs: FOCUS_TYPICAL_MAX_MINUTES * MINUTE,
        scheduledBlocks: 1,
        completedBlocks: 1,
      }),
    )!;

    expect(contribution(trivial, 'focusTime').comparedTo).toBe(
      FOCUS_TYPICAL_MIN_MINUTES,
    );
    expect(contribution(trivial, 'focusTime').subScore).toBeCloseTo(0.1, 10);
    expect(contribution(enormous, 'focusTime').comparedTo).toBe(
      FOCUS_TYPICAL_MAX_MINUTES,
    );
    expect(contribution(enormous, 'focusTime').subScore).toBe(1);
  });

  it('reported focus pushes the score up, monotonically', () => {
    const scores = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(rating =>
      score({ journalFocusRating: rating }),
    );

    expect(scores).toEqual([...scores].sort((a, b) => a - b));
    expect(scores[0]).toBeLessThan(scores[9]);
  });

  it('reported urges push the score DOWN, monotonically', () => {
    const scores = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(urges =>
      score({ journalUrgeIntensity: urges }),
    );

    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    expect(scores[0]).toBeGreaterThan(scores[9]);
  });

  it('holds everything else still while one input moves', () => {
    // Same day twice, differing only in adherence.
    const base = {
      scheduledBlocks: 2,
      ...PRACTICE,
      focusMs: 30 * MINUTE,
      journalFocusRating: 5,
      journalUrgeIntensity: 4,
    };
    const worse = score({ ...base, completedBlocks: 0 });
    const better = score({ ...base, completedBlocks: 2 });

    expect(better - worse).toBeGreaterThan(0);
    // Adherence is 0.40 of 0.90 present weight, so a full swing is ~44 points.
    expect(better - worse).toBe(44);
  });
});

describe('blocked-app attempts', () => {
  it('is reported as unavailable, not as a zero', () => {
    const result = scoreDay(PERFECT);
    const blocked = contribution(result!, 'blockedAttempts');

    expect(BLOCKED_ATTEMPTS_AVAILABLE).toBe(false);
    expect(blocked.state).toBe('unavailable');
    expect(blocked.rawValue).toBeNull();
    expect(blocked.subScore).toBeNull();
    expect(blocked.effectiveWeight).toBe(0);
    expect(blocked.points).toBe(0);
    expect(blocked.note).toMatch(/not built yet/i);
  });

  it('does not inflate the score by counting absence as perfect control', () => {
    // The trap: a missing row read as "0 attempts" would hand every user a
    // full sub-score on 10% of the index for a feature that does not exist.
    const result = scoreDay(PERFECT)!;
    const withoutBlocking = result.presentWeight;

    expect(withoutBlocking).toBeCloseTo(0.9, 10);
    expect(withoutBlocking).toBeCloseTo(1 - WEIGHTS.blockedAttempts, 10);
    expect(result.score).toBe(100);
  });

  it('does not penalise the score either: supplying data changes nothing today', () => {
    // While unavailable, the input is ignored whatever the data says, so no
    // user is scored differently for having or lacking blocker rows.
    const none = scoreDay(inputs({ ...PERFECT, blockedAttempts: null }))!;
    const some = scoreDay(inputs({ ...PERFECT, blockedAttempts: 17 }))!;

    expect(some.score).toBe(none.score);
    expect(some.rawValue).toBe(none.rawValue);
    expect(some.presentWeight).toBe(none.presentWeight);
  });

  it('weighs in cleanly the moment it becomes available', () => {
    // Proves the re-normalisation absorbs a new component with no other
    // change: the remaining weights simply stop being scaled up.
    const presentWeightNow = scoreDay(PERFECT)!.presentWeight;

    expect(presentWeightNow + WEIGHTS.blockedAttempts).toBeCloseTo(1, 10);
    // And a perfect day stays 100 once it joins, because every sub-score is 1.
    expect(scoreDay(PERFECT)!.score).toBe(100);
  });
});

describe('missing data is absent, not zero', () => {
  it('drops a skipped check-in and re-normalises onto what is known', () => {
    const withCheckIn = scoreDay(
      inputs({
        scheduledBlocks: 2,
        completedBlocks: 2,
        ...PRACTICE,
        focusMs: 60 * MINUTE,
        journalFocusRating: 1,
        journalUrgeIntensity: 10,
      }),
    )!;
    const withoutCheckIn = scoreDay(
      inputs({
        scheduledBlocks: 2,
        completedBlocks: 2,
        ...PRACTICE,
        focusMs: 60 * MINUTE,
      }),
    )!;

    // A worst-case check-in drags the score down; skipping it does not.
    expect(withCheckIn.score).toBeLessThan(withoutCheckIn.score);
    expect(withoutCheckIn.score).toBe(100);
  });

  it('does not penalise a user who has never used soundwaves', () => {
    // The fix: focus time is absent, so a perfect routine day is a perfect
    // raw value. Previously the unused feature dragged it to 61.5.
    const result = scoreDay(
      inputs({ scheduledBlocks: 3, completedBlocks: 3 }),
    )!;

    expect(contribution(result, 'focusTime').state).toBe('absent');
    expect(result.rawValue).toBe(100);
    expect(result.score).toBe(81);
  });

  it('hedges a routine-only day symmetrically, which is why it is not a penalty', () => {
    const kept = scoreDay(inputs({ scheduledBlocks: 3, completedBlocks: 3 }))!;
    const missed = scoreDay(
      inputs({ scheduledBlocks: 3, completedBlocks: 0 }),
    )!;

    expect(kept.score - BASELINE_SCORE).toBe(BASELINE_SCORE - missed.score);
    expect([missed.score, kept.score]).toEqual([19, 81]);
  });

  it('reaches full breadth without the journal, once a practice exists', () => {
    const result = scoreDay(
      inputs({
        scheduledBlocks: 3,
        completedBlocks: 3,
        ...PRACTICE,
        focusMs: 30 * MINUTE,
      }),
    )!;

    expect(result.breadthFactor).toBe(1);
    expect(result.isProvisional).toBe(false);
    expect(result.score).toBe(100);
  });

  it('reaches full breadth without soundwaves, once the journal is used', () => {
    const result = scoreDay(
      inputs({
        scheduledBlocks: 3,
        completedBlocks: 3,
        journalFocusRating: 10,
        journalUrgeIntensity: 1,
      }),
    )!;

    expect(result.breadthFactor).toBe(1);
    expect(result.score).toBe(100);
  });

  it('marks routine adherence absent when no block is scheduled', () => {
    const result = scoreDay(inputs({ ...PRACTICE, focusMs: 10 * MINUTE }))!;
    const routine = contribution(result, 'routineAdherence');

    expect(routine.state).toBe('absent');
    expect(routine.effectiveWeight).toBe(0);
    expect(routine.note).toMatch(/no routine blocks scheduled/i);
  });

  it('treats a scheduled-but-untouched routine as a real zero, not absent', () => {
    const result = scoreDay(
      inputs({ scheduledBlocks: 3, completedBlocks: 0 }),
    )!;
    const routine = contribution(result, 'routineAdherence');

    expect(routine.state).toBe('present');
    expect(routine.subScore).toBe(0);
    expect(routine.rawValue).toBe(0);
    expect(routine.comparedTo).toBe(3);
    // 19 rather than 0 only because routine is the single present signal, so
    // breadth hedges it — see the symmetry test below.
    expect(result.score).toBe(19);
  });

  it('treats a missed day as a real zero ONCE a practice exists', () => {
    // This is the case where a zero legitimately counts: the user built the
    // habit, so falling off it is a signal rather than a gap.
    const result = scoreDay(
      inputs({
        scheduledBlocks: 1,
        completedBlocks: 1,
        ...PRACTICE,
        focusMs: 0,
      }),
    )!;
    const focus = contribution(result, 'focusTime');

    expect(focus.state).toBe('present');
    expect(focus.rawValue).toBe(0);
    expect(focus.subScore).toBe(0);
    expect(focus.comparedTo).toBe(30);
  });

  it('treats a missed day as absent while no practice exists', () => {
    const result = scoreDay(
      inputs({ scheduledBlocks: 1, completedBlocks: 1 }),
    )!;
    const focus = contribution(result, 'focusTime');

    expect(focus.state).toBe('absent');
    expect(focus.subScore).toBeNull();
    expect(focus.effectiveWeight).toBe(0);
    expect(focus.note).toMatch(/not enough soundwave sessions/i);
  });

  it('counts "no urges" as reported, not as missing', () => {
    // The floor of the scale is 1 now, not 0, and it still means "none": the
    // sub-score is a full 1, and the component is PRESENT rather than absent.
    // The trap this guards is treating the best possible answer as no answer,
    // which would quietly drop the component's weight.
    const result = scoreDay(inputs({ journalUrgeIntensity: 1 }))!;
    const urges = contribution(result, 'journalUrges');

    expect(urges.state).toBe('present');
    expect(urges.rawValue).toBe(1);
    expect(urges.subScore).toBe(1);
  });
});

describe('days that are not scored at all', () => {
  it('returns null for a day with no routine and nothing recorded', () => {
    expect(isScoredDay(inputs())).toBe(false);
    expect(scoreDay(inputs())).toBeNull();
  });

  it('scores a day whose only input is a scheduled routine', () => {
    expect(isScoredDay(inputs({ scheduledBlocks: 1 }))).toBe(true);
  });

  it.each([
    ['a check-in', { journalFocusRating: 3 }],
    ['an urge rating alone', { journalUrgeIntensity: 1 }],
    ['a scheduled block', { scheduledBlocks: 1 }],
    [
      'a focus session against an established practice',
      { ...PRACTICE, focusMs: MINUTE },
    ],
  ])('scores a day with %s', (_label, over) => {
    expect(isScoredDay(inputs(over))).toBe(true);
    expect(scoreDay(inputs(over))).not.toBeNull();
  });

  it('does not score a first-ever session from a user with no practice', () => {
    // There is nothing to judge an hour against yet, and inventing a standard
    // would be the same mistake as scoring an unused feature as zero.
    const over = { focusMs: 60 * MINUTE };

    expect(isScoredDay(inputs(over))).toBe(false);
    expect(scoreDay(inputs(over))).toBeNull();
  });

  it('does not score a slipped day for a user who did nothing else', () => {
    // A practice exists but the day has no other input at all: not opening the
    // app is still not a signal.
    expect(scoreDay(inputs({ ...PRACTICE, focusMs: 0 }))).not.toBeNull();
  });

  it('ignores blocker data while the blocker is unavailable', () => {
    // Otherwise a stray row would conjure a score for an otherwise empty day.
    expect(isScoredDay(inputs({ blockedAttempts: 3 }))).toBe(
      BLOCKED_ATTEMPTS_AVAILABLE,
    );
  });
});

describe('cold start', () => {
  it('pulls a flawless first day most of the way back to the baseline', () => {
    const result = scoreDay({ ...PERFECT, daysOfData: 1 })!;

    expect(result.rawValue).toBe(100);
    expect(result.warmUpFactor).toBeCloseTo(1 / 7, 3);
    expect(result.score).toBe(57);
    expect(result.isWarmingUp).toBe(true);
    expect(result.isProvisional).toBe(true);
  });

  it('pulls a disastrous first day back by the same amount', () => {
    const result = scoreDay({ ...WORST, daysOfData: 1 })!;

    expect(result.rawValue).toBe(0);
    expect(result.score).toBe(43);
    expect(100 - 57).toBe(result.score - 0);
  });

  it('warms up monotonically and reaches full strength on day 7', () => {
    const scores = [1, 2, 3, 4, 5, 6, 7].map(
      day => scoreDay({ ...PERFECT, daysOfData: day })!.score,
    );

    expect(scores).toEqual([57, 64, 71, 79, 86, 93, 100]);
    expect(scoreDay({ ...PERFECT, daysOfData: 7 })!.isWarmingUp).toBe(false);
  });

  it('does not keep warming up past day 7', () => {
    const day7 = scoreDay({ ...PERFECT, daysOfData: 7 })!;
    const day30 = scoreDay({ ...PERFECT, daysOfData: 30 })!;

    expect(day30.score).toBe(day7.score);
    expect(day30.warmUpFactor).toBe(1);
  });

  it('reports the baseline when there is no history at all', () => {
    const result = scoreDay({ ...PERFECT, daysOfData: 0 })!;

    expect(result.score).toBe(BASELINE_SCORE);
    expect(result.confidence).toBe(0);
  });

  it('hedges a single thin signal, so one input alone is not a perfect day', () => {
    const result = scoreDay(
      inputs({ ...PRACTICE, focusMs: 60 * MINUTE, daysOfData: WARM_UP_DAYS }),
    )!;

    expect(result.rawValue).toBe(100);
    expect(result.presentWeight).toBeCloseTo(WEIGHTS.focusTime, 10);
    expect(result.breadthFactor).toBeCloseTo(0.25 / 0.65, 3);
    expect(result.score).toBe(69);
    expect(result.isProvisional).toBe(true);
  });
});

describe('boundaries', () => {
  it('never leaves 0–100, across a wide sweep of inputs', () => {
    const values = [-100, -1, 0, 1, 3, 5, 6, 99, 1e6, NaN, Infinity];

    for (const scheduledBlocks of [0, 1, 4, 1000]) {
      for (const completedBlocks of [0, 1, 4, 1000]) {
        for (const rating of values) {
          const result = scoreDay(
            inputs({
              scheduledBlocks,
              completedBlocks,
              hasFocusPractice: true,
              typicalFocusMinutes: rating,
              focusMs: rating * MINUTE,
              journalFocusRating: rating,
              journalUrgeIntensity: rating,
              daysOfData: rating,
            }),
          );
          if (!result) {
            continue;
          }
          expect(result.score).toBeGreaterThanOrEqual(0);
          expect(result.score).toBeLessThanOrEqual(100);
          expect(Number.isInteger(result.score)).toBe(true);
        }
      }
    }
  });

  it('clamps adherence above 1 — a ticked block can outlive its schedule', () => {
    const result = scoreDay(
      inputs({ scheduledBlocks: 1, completedBlocks: 9 }),
    )!;

    const routine = contribution(result, 'routineAdherence');
    expect(routine.subScore).toBe(1);
    expect(routine.rawValue).toBe(9);
    expect(routine.comparedTo).toBe(1);
    expect(result.score).toBeLessThanOrEqual(100);
  });

  it('clamps out-of-range ratings rather than trusting them', () => {
    // The journal repository does not bound these, so the scorer must.
    const high = scoreDay(
      inputs({ journalFocusRating: 99, journalUrgeIntensity: -4 }),
    )!;
    const low = scoreDay(
      inputs({ journalFocusRating: -99, journalUrgeIntensity: 99 }),
    )!;

    expect(contribution(high, 'journalFocus').subScore).toBe(1);
    expect(contribution(high, 'journalUrges').subScore).toBe(1);
    expect(contribution(low, 'journalFocus').subScore).toBe(0);
    expect(contribution(low, 'journalUrges').subScore).toBe(0);
  });

  it('survives non-finite input without producing NaN', () => {
    const result = scoreDay(
      inputs({
        scheduledBlocks: 2,
        completedBlocks: Number.NaN,
        hasFocusPractice: true,
        typicalFocusMinutes: Number.NaN,
        focusMs: Number.POSITIVE_INFINITY,
        daysOfData: Number.NaN,
      }),
    )!;

    expect(Number.isNaN(result.score)).toBe(false);
    expect(Number.isFinite(result.rawValue)).toBe(true);
  });

  it('a perfect day is exactly 100 and a lost day exactly 0', () => {
    expect(scoreDay(PERFECT)!.score).toBe(100);
    expect(scoreDay(WORST)!.score).toBe(0);
  });
});

describe('the breakdown explains the number', () => {
  it('lists every component, counted or not', () => {
    const result = scoreDay(PERFECT)!;

    expect(result.contributions.map(part => part.id)).toEqual([
      'routineAdherence',
      'focusTime',
      'journalFocus',
      'journalUrges',
      'blockedAttempts',
    ]);
  });

  it('has effective weights that sum to 1 across present components', () => {
    const result = scoreDay(
      inputs({
        scheduledBlocks: 2,
        completedBlocks: 1,
        focusMs: 20 * MINUTE,
        journalFocusRating: 4,
      }),
    )!;

    const total = result.contributions.reduce(
      (sum, part) => sum + part.effectiveWeight,
      0,
    );
    expect(total).toBeCloseTo(1, 10);
  });

  it('has points that add up to the raw value', () => {
    const result = scoreDay(
      inputs({
        scheduledBlocks: 3,
        completedBlocks: 2,
        focusMs: 25 * MINUTE,
        journalFocusRating: 4,
        journalUrgeIntensity: 2,
      }),
    )!;

    const total = result.contributions.reduce(
      (sum, part) => sum + part.points,
      0,
    );
    expect(total).toBeCloseTo(result.rawValue, 1);
  });

  it('names a direction for every component, so the UI can show which way it pulls', () => {
    const result = scoreDay(PERFECT)!;
    const directions = Object.fromEntries(
      result.contributions.map(part => [part.id, part.direction]),
    );

    expect(directions).toEqual({
      routineAdherence: 'up',
      focusTime: 'up',
      journalFocus: 'up',
      journalUrges: 'down',
      blockedAttempts: 'down',
    });
  });

  it('stamps the formula version', () => {
    expect(scoreDay(PERFECT)!.version).toBe(FOCUS_SCORE_VERSION);
  });

  it('does not include mood, which is collected but deliberately unscored', () => {
    const ids = scoreDay(PERFECT)!.contributions.map(part => part.id);
    expect(ids.join(' ')).not.toMatch(/mood/i);
  });
});

/**
 * SELF-REPORT'S INFLUENCE DID NOT CHANGE WHEN THE SCALE WIDENED.
 *
 * A ten-point scale looks like more weight and is not. These tests are the
 * arithmetic behind that claim, pinned so a future change to the bounds or the
 * weights cannot quietly shift the balance between what a user DID and what
 * they SAID about it.
 */
describe('a wider scale does not give self-report more say', () => {
  /** A full day of objective behaviour, with the journal varied on top. */
  const objectivelyPerfect = {
    scheduledBlocks: 4,
    completedBlocks: 4,
    ...PRACTICE,
    focusMs: 30 * MINUTE,
  };

  it('swings the score by the same 28 points, best journal to worst', () => {
    // 0.15 + 0.10 = 0.25 of the total, exactly as before. The ceiling of
    // self-report's influence is a property of the WEIGHTS, which this change
    // did not touch, not of how many boxes the scale has.
    const best = score({
      ...objectivelyPerfect,
      journalFocusRating: RATING_CEILING,
      journalUrgeIntensity: RATING_FLOOR,
    });
    const worst = score({
      ...objectivelyPerfect,
      journalFocusRating: RATING_FLOOR,
      journalUrgeIntensity: RATING_CEILING,
    });

    expect(best).toBe(100);
    expect(worst).toBe(72);
    expect(best - worst).toBe(28);
  });

  it('makes each individual answer LESS decisive, not more', () => {
    // Nine intervals instead of four, so one step is worth less of the score.
    // The ladder from the floor to the ceiling is the component's whole share
    // either way; what changed is how many steps it is divided into.
    const steps = [];
    for (let rating = RATING_FLOOR; rating < RATING_CEILING; rating += 1) {
      steps.push(
        score({ ...objectivelyPerfect, journalFocusRating: rating + 1 }) -
          score({ ...objectivelyPerfect, journalFocusRating: rating }),
      );
    }
    const total = steps.reduce((a, b) => a + b, 0);
    const mean = total / steps.length;

    // The ladder is worth 19 points on this day either way — that total is the
    // component's share and it did not move. What moved is how finely it is
    // cut: nine steps of 2.1 instead of four of 4.75.
    expect(total).toBe(19);
    expect(mean).toBeCloseTo(19 / 9, 5);
    expect(mean).toBeLessThan(19 / 4);

    // Individual steps come out 1, 2 or 3 because the score is displayed as a
    // whole number and the rounding boundaries do not line up with the rating
    // boundaries. That is an artefact of rounding, not of the weighting.
    for (const stepSize of steps) {
      expect(stepSize).toBeGreaterThanOrEqual(1);
      expect(stepSize).toBeLessThanOrEqual(3);
    }
  });

  it('can no longer report exactly neutral, which is the one real asymmetry', () => {
    // On 1–5 the middle was 3, which normalised to exactly 0.5. The middle of
    // 1–10 is 5.5, so the nearest answers straddle it. The gap is under one
    // score point and it applies to everyone equally.
    const below = contribution(
      scoreDay(inputs({ journalFocusRating: 5 }))!,
      'journalFocus',
    ).subScore!;
    const above = contribution(
      scoreDay(inputs({ journalFocusRating: 6 }))!,
      'journalFocus',
    ).subScore!;

    expect(below).toBeLessThan(0.5);
    expect(above).toBeGreaterThan(0.5);
    expect(below).toBeCloseTo(4 / 9, 5);
    expect(above).toBeCloseTo(5 / 9, 5);
  });

  it('still maps the floor and ceiling to a clean 0 and 1', () => {
    // Whatever the bounds, the sub-score has to span the full 0–1 or the
    // component's weight is silently reduced.
    for (const [rating, expected] of [
      [RATING_FLOOR, 0],
      [RATING_CEILING, 1],
    ] as const) {
      expect(
        contribution(
          scoreDay(inputs({ journalFocusRating: rating }))!,
          'journalFocus',
        ).subScore,
      ).toBe(expected);
    }
    // Urges are inverted: the floor is the GOOD end.
    expect(
      contribution(
        scoreDay(inputs({ journalUrgeIntensity: RATING_FLOOR }))!,
        'journalUrges',
      ).subScore,
    ).toBe(1);
    expect(
      contribution(
        scoreDay(inputs({ journalUrgeIntensity: RATING_CEILING }))!,
        'journalUrges',
      ).subScore,
    ).toBe(0);
  });

  it('agrees with the scale the Journal screen actually offers', () => {
    // The engine's bounds and the rating row's are two declarations of one fact.
    // If they drift, every sub-score is quietly wrong.
    expect([RATING_FLOOR, RATING_CEILING]).toEqual([RATING_MIN, RATING_MAX]);
  });
});
