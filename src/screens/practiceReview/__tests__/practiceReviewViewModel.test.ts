/**
 * The threshold gating and the shapes it produces. Pure.
 */
import type { ActivityAdoption } from '../../../data/models';
import type {
  ActivityOverlap,
  ActivityScoreSplit,
} from '../../../data/repositories/activityAnalysisRepository';
import {
  MIN_KEPT_DAYS,
  MIN_OTHER_DAYS,
  MIN_SPAN_DAYS,
  comparisonSentence,
  derivePracticeReview,
  overlapSentence,
  spanSentence,
  waitingSentence,
  type PracticeReviewInput,
} from '../practiceReviewViewModel';

const split = (over: Partial<ActivityScoreSplit> = {}): ActivityScoreSplit => ({
  activityId: 'water_on_waking',
  tier: 'two_minute',
  withDays: 6,
  withoutDays: 6,
  withAverage: 74.4,
  withoutAverage: 68.2,
  firstKeptOn: '2026-12-01',
  lastKeptOn: '2026-12-12',
  ...over,
});

const input = (
  over: Partial<PracticeReviewInput> = {},
): PracticeReviewInput => ({
  splits: [split()],
  overlaps: [],
  adoptions: [],
  spanScores: {},
  settledDays: 12,
  rangeDays: 90,
  ...over,
});

const firstRow = (over: Partial<PracticeReviewInput> = {}) =>
  derivePracticeReview(input(over)).rows[0];

describe('the threshold', () => {
  it('needs five kept days and five other days', () => {
    expect(MIN_KEPT_DAYS).toBe(5);
    expect(MIN_OTHER_DAYS).toBe(5);
  });

  it('shows a comparison once both sides clear it', () => {
    const row = firstRow({
      splits: [split({ withDays: 5, withoutDays: 5 })],
    });

    expect(row.state).toBe('ready');
    expect(row.keptAverage).toBe(74);
    expect(row.otherAverage).toBe(68);
  });

  it.each([0, 1, 2, 3, 4])(
    'withholds the averages entirely at %i kept days',
    withDays => {
      const row = firstRow({ splits: [split({ withDays })] });

      // Not greyed out — absent. A number on screen gets read however it is
      // styled, so below the threshold there is no number.
      expect(row.keptAverage).toBeNull();
      expect(row.otherAverage).toBeNull();
      expect(row.pointsApart).toBeNull();
      expect(row.higherSide).toBeNull();
    },
  );

  it.each([0, 1, 2, 3, 4])(
    'withholds them at %i other days, however many kept days there are',
    withoutDays => {
      const row = firstRow({
        splits: [split({ withDays: 40, withoutDays })],
      });

      expect(row.state).toBe('too_few_other');
      expect(row.keptAverage).toBeNull();
      expect(row.otherAverage).toBeNull();
    },
  );

  it('distinguishes never-logged from logged-but-thin', () => {
    expect(firstRow({ splits: [split({ withDays: 0 })] }).state).toBe(
      'no_logs',
    );
    expect(firstRow({ splits: [split({ withDays: 2 })] }).state).toBe(
      'too_few_kept',
    );
  });

  it('counts how many more days are needed', () => {
    const row = firstRow({ splits: [split({ withDays: 2, withoutDays: 1 })] });

    expect(row.keptDaysNeeded).toBe(3);
    expect(row.otherDaysNeeded).toBe(4);
  });

  it('reports how many practices cleared the threshold', () => {
    const model = derivePracticeReview(
      input({
        splits: [
          split({ activityId: 'water_on_waking', withDays: 6 }),
          split({ activityId: 'twenty_breaths', withDays: 2 }),
          split({ activityId: 'cook_one_meal', withDays: 9 }),
        ],
      }),
    );

    expect(model.readyCount).toBe(2);
    expect(model.loggedCount).toBe(3);
  });

  it('rounds the averages to whole points', () => {
    const row = firstRow({
      splits: [split({ withAverage: 74.6, withoutAverage: 68.4 })],
    });

    expect(row.keptAverage).toBe(75);
    expect(row.otherAverage).toBe(68);
    expect(row.pointsApart).toBe(7);
  });

  it('describes the gap without a direction of influence', () => {
    const higher = firstRow({
      splits: [split({ withAverage: 80, withoutAverage: 70 })],
    });
    const lower = firstRow({
      splits: [split({ withAverage: 70, withoutAverage: 80 })],
    });
    const level = firstRow({
      splits: [split({ withAverage: 72, withoutAverage: 72 })],
    });

    // The distance is non-negative both ways round: it is a gap between two
    // numbers, not an amount of improvement.
    expect(higher.pointsApart).toBe(10);
    expect(lower.pointsApart).toBe(10);
    expect(higher.higherSide).toBe('kept');
    expect(lower.higherSide).toBe('other');
    expect(level.higherSide).toBe('level');
  });
});

describe('overlap', () => {
  const overlap = (other: string, sharedDays: number): ActivityOverlap => ({
    activityId: 'water_on_waking',
    otherActivityId: other,
    sharedDays,
  });

  it('attaches other practices kept on the same days', () => {
    const row = firstRow({
      overlaps: [overlap('twenty_breaths', 4), overlap('cook_one_meal', 2)],
    });

    expect(row.overlaps.map(o => o.activityId)).toEqual([
      'twenty_breaths',
      'cook_one_meal',
    ]);
    expect(row.overlaps[0].name).toBe('Twenty slow breaths');
  });

  it('says the difference cannot be put down to either', () => {
    const row = firstRow({ overlaps: [overlap('twenty_breaths', 4)] });
    const sentence = overlapSentence(row)!;

    expect(sentence).toContain('cannot be put down to either');
    expect(sentence).toContain('Twenty slow breaths');
  });

  it('lists several overlapping practices readably', () => {
    const row = firstRow({
      overlaps: [overlap('twenty_breaths', 4), overlap('cook_one_meal', 3)],
    });

    expect(overlapSentence(row)).toContain(
      'Twenty slow breaths and Cook one meal, no screen',
    );
  });

  it('says nothing when nothing overlapped', () => {
    expect(overlapSentence(firstRow())).toBeNull();
  });

  it('reports overlap even below the threshold', () => {
    // Learning early that several at once is unattributable is the point.
    const row = firstRow({
      splits: [split({ withDays: 2 })],
      overlaps: [overlap('twenty_breaths', 2)],
    });

    expect(row.state).toBe('too_few_kept');
    expect(overlapSentence(row)).not.toBeNull();
  });
});

describe('a multi-day run', () => {
  const adoption: ActivityAdoption = {
    id: 'ad_1',
    activityId: 'three_days_water_only',
    tier: 'multi_day',
    startedOn: '2026-12-01',
    endsOn: '2026-12-03',
    status: 'completed',
    createdAtMs: 0,
    updatedAtMs: 0,
  };

  it('carries the period and the days after it', () => {
    const row = firstRow({
      splits: [split({ activityId: 'three_days_water_only' })],
      adoptions: [adoption],
      spanScores: {
        ad_1: {
          adoptionId: 'ad_1',
          duringDays: 3,
          duringAverage: 61.5,
          afterDays: 7,
          afterAverage: 78.2,
        },
      },
    });

    expect(row.spans).toHaveLength(1);
    expect(row.spans[0]).toEqual(
      expect.objectContaining({
        duringDays: 3,
        duringAverage: 62,
        afterDays: 7,
        afterAverage: 78,
        hasEnough: true,
      }),
    );
  });

  it.each([
    [MIN_SPAN_DAYS - 1, 7],
    [7, MIN_SPAN_DAYS - 1],
  ])('withholds the comparison at %i during and %i after', (during, after) => {
    const row = firstRow({
      splits: [split({ activityId: 'three_days_water_only' })],
      adoptions: [adoption],
      spanScores: {
        ad_1: {
          adoptionId: 'ad_1',
          duringDays: during,
          duringAverage: 60,
          afterDays: after,
          afterAverage: 80,
        },
      },
    });

    expect(row.spans[0].hasEnough).toBe(false);
    expect(spanSentence(row.spans[0])).toContain('Too few scored days');
  });

  it('ignores a run the queries could not score', () => {
    const row = firstRow({
      splits: [split({ activityId: 'three_days_water_only' })],
      adoptions: [adoption],
      spanScores: { ad_1: null },
    });

    expect(row.spans).toEqual([]);
  });
});

describe('sentences', () => {
  it('states both averages and both day counts', () => {
    const row = firstRow({
      splits: [split({ withDays: 6, withoutDays: 9 })],
    });

    expect(comparisonSentence(row)).toBe(
      'Your score averaged 74 on the 6 days you kept this, and 68 on the ' +
        'other 9 scored days.',
    );
  });

  it('says how far off the threshold a thin practice is', () => {
    expect(
      waitingSentence(firstRow({ splits: [split({ withDays: 2 })] })),
    ).toContain('3 more');
  });

  it('explains a one-sided history', () => {
    const row = firstRow({
      splits: [split({ withDays: 40, withoutDays: 1 })],
    });

    expect(waitingSentence(row)).toContain('days of both kinds');
  });

  it('handles a day of each without mangling the plural', () => {
    const row = firstRow({ splits: [split({ withDays: 1, withoutDays: 1 })] });

    expect(waitingSentence(row)).toContain('1 day so far');
    expect(waitingSentence(row)).not.toContain('1 days');
  });
});
