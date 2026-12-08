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
  FOCUS_MINUTES_FOR_FULL_CREDIT,
  FOCUS_SCORE_VERSION,
  WARM_UP_DAYS,
  WEIGHTS,
  isScoredDay,
  scoreDay,
  type FocusScoreComponentId,
  type FocusScoreInputs,
} from '../focusScore';

const MINUTE = 60_000;

/** Warmed up by default, so a test sees the formula and not the cold start. */
function inputs(over: Partial<FocusScoreInputs> = {}): FocusScoreInputs {
  return {
    localDate: '2026-06-15',
    scheduledBlocks: 0,
    completedBlocks: 0,
    focusMs: 0,
    journalFocusRating: null,
    journalUrgeIntensity: null,
    blockedAttempts: null,
    daysOfData: WARM_UP_DAYS,
    ...over,
  };
}

/** A day with every available input at its best. */
const PERFECT = inputs({
  scheduledBlocks: 4,
  completedBlocks: 4,
  focusMs: FOCUS_MINUTES_FOR_FULL_CREDIT * MINUTE,
  journalFocusRating: 5,
  journalUrgeIntensity: 0,
});

/** The same day with every available input at its worst. */
const WORST = inputs({
  scheduledBlocks: 4,
  completedBlocks: 0,
  focusMs: 0,
  journalFocusRating: 1,
  journalUrgeIntensity: 5,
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
    // 4/4 kept, no focus time, no check-in: 0.40 of 0.65 present weight.
    expect(scores[4]).toBe(62);
    expect(scores[0]).toBe(0);
  });

  it('focus time pushes the score up, and saturates at the cap', () => {
    // A kept routine holds the day steady: with nothing at all recorded the
    // day would not be scored, which is tested separately.
    const at = (minutes: number) =>
      score({
        scheduledBlocks: 1,
        completedBlocks: 1,
        focusMs: minutes * MINUTE,
      });

    expect(at(0)).toBeLessThan(at(15));
    expect(at(15)).toBeLessThan(at(30));
    expect(at(30)).toBeLessThan(at(60));
    // Past the cap, more listening buys nothing.
    expect(at(60)).toBe(at(120));
    expect(at(60)).toBe(at(600));
  });

  it('reported focus pushes the score up, monotonically', () => {
    const scores = [1, 2, 3, 4, 5].map(rating =>
      score({ journalFocusRating: rating }),
    );

    expect(scores).toEqual([...scores].sort((a, b) => a - b));
    expect(scores[0]).toBeLessThan(scores[4]);
  });

  it('reported urges push the score DOWN, monotonically', () => {
    const scores = [0, 1, 2, 3, 4, 5].map(urges =>
      score({ journalUrgeIntensity: urges }),
    );

    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    expect(scores[0]).toBeGreaterThan(scores[5]);
  });

  it('holds everything else still while one input moves', () => {
    // Same day twice, differing only in adherence.
    const base = {
      scheduledBlocks: 2,
      focusMs: 30 * MINUTE,
      journalFocusRating: 3,
      journalUrgeIntensity: 2,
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
    expect(blocked.note).toMatch(/not set up yet/i);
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
        focusMs: 60 * MINUTE,
        journalFocusRating: 1,
        journalUrgeIntensity: 5,
      }),
    )!;
    const withoutCheckIn = scoreDay(
      inputs({
        scheduledBlocks: 2,
        completedBlocks: 2,
        focusMs: 60 * MINUTE,
      }),
    )!;

    // A worst-case check-in drags the score down; skipping it does not.
    expect(withCheckIn.score).toBeLessThan(withoutCheckIn.score);
    expect(withoutCheckIn.score).toBe(100);
  });

  it('never penalises a user for only using part of the app', () => {
    // Routine kept perfectly, nothing else: full breadth, reported in full.
    const result = scoreDay(
      inputs({ scheduledBlocks: 3, completedBlocks: 3 }),
    )!;

    expect(result.breadthFactor).toBe(1);
    expect(result.isProvisional).toBe(false);
  });

  it('marks routine adherence absent when no block is scheduled', () => {
    const result = scoreDay(inputs({ focusMs: 10 * MINUTE }))!;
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
    expect(result.score).toBe(0);
  });

  it('treats a day with no focus session as a real zero, not absent', () => {
    // Focus time is logged automatically, so no session means no session —
    // that is information, unlike an unanswered question.
    const result = scoreDay(
      inputs({ scheduledBlocks: 1, completedBlocks: 1 }),
    )!;
    const focus = contribution(result, 'focusTime');

    expect(focus.state).toBe('present');
    expect(focus.rawValue).toBe(0);
    expect(focus.subScore).toBe(0);
  });

  it('counts a zero urge rating as reported, not as missing', () => {
    const result = scoreDay(inputs({ journalUrgeIntensity: 0 }))!;
    const urges = contribution(result, 'journalUrges');

    expect(urges.state).toBe('present');
    expect(urges.rawValue).toBe(0);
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
    ['a focus session', { focusMs: MINUTE }],
    ['a completed block', { completedBlocks: 1 }],
  ])('scores a day with %s', (_label, over) => {
    expect(isScoredDay(inputs(over))).toBe(true);
    expect(scoreDay(inputs(over))).not.toBeNull();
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

  it('hedges a single thin signal, so one hour of audio is not a perfect day', () => {
    const result = scoreDay(
      inputs({ focusMs: 60 * MINUTE, daysOfData: WARM_UP_DAYS }),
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

    expect(contribution(result, 'routineAdherence').subScore).toBe(1);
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
