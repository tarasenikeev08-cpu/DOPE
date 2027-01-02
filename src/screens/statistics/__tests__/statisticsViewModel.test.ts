import {
  EVERY_DAY,
  type RoutineBlock,
  type RoutineCompletion,
} from '../../../data/models';
import {
  deriveStatistics,
  keptRoutineDays,
  statsPeriod,
  type StatisticsQueryResult,
} from '../statisticsViewModel';

/** A Wednesday. Its week is Monday 8 to Sunday 14 June. */
const TODAY = '2026-06-10';

const EMPTY: StatisticsQueryResult = {
  rangeDays: 7,
  today: TODAY,
  scores: [],
  previousScores: [],
  triggerSummary: {
    entryCount: 0,
    taggedEntryCount: 0,
    averageUrgeIntensity: null,
    topTriggers: [],
  },
  focusTotal: { totalMs: 0, sessionCount: 0 },
  blocks: [],
  completions: [],
};

const score = (localDate: string, value: number) => ({
  localDate,
  score: value,
  breakdown: {},
  computedAtMs: 0,
});

/** Identical behaviour every day; only the warm-up hold on it loosens. */
const settling = (localDate: string, value: number, warmUpFactor: number) => ({
  ...score(localDate, value),
  breakdown: { rawValue: 85, breadthFactor: 1, warmUpFactor },
});

const focusOf = (over: Partial<StatisticsQueryResult>) =>
  deriveStatistics({ ...EMPTY, ...over }).focus;

describe('the period', () => {
  it('is the calendar week, Monday to Sunday, whatever day it is', () => {
    const week = {
      from: '2026-06-08',
      to: '2026-06-14',
      previousFrom: '2026-06-01',
      previousTo: '2026-06-07',
    };
    expect(statsPeriod(7, '2026-06-08')).toEqual(week);
    expect(statsPeriod(7, TODAY)).toEqual(week);
    expect(statsPeriod(7, '2026-06-14')).toEqual(week);
  });

  it('ends today for the longer ranges, and never overlaps the one before', () => {
    expect(statsPeriod(30, TODAY)).toEqual({
      from: '2026-05-12',
      to: TODAY,
      previousFrom: '2026-04-12',
      previousTo: '2026-05-11',
    });
  });
});

describe('focus trend', () => {
  it('reports empty when nothing is scored', () => {
    expect(focusOf({})).toMatchObject({
      headline: '—',
      headlineLabel: 'No scores',
      average: null,
      change: null,
      scoredCount: 0,
    });
  });

  it('emits one slot per calendar day, with gaps as null not zero', () => {
    const { slots } = focusOf({
      scores: [score('2026-06-08', 0), score(TODAY, 64)],
    });
    expect(slots.map(slot => slot.localDate)).toEqual([
      '2026-06-08',
      '2026-06-09',
      '2026-06-10',
      '2026-06-11',
      '2026-06-12',
      '2026-06-13',
      '2026-06-14',
    ]);
    expect(slots.map(slot => slot.score)).toEqual([
      0,
      null,
      64,
      null,
      null,
      null,
      null,
    ]);
    expect(slots.filter(slot => slot.isToday)).toHaveLength(1);
    expect(slots[2]).toMatchObject({ isToday: true, isBest: true });
  });

  it('averages the days it has, and says how the week before compares', () => {
    const lastWeek = [score('2026-06-02', 66), score('2026-06-03', 70)];
    const change = (now: number) =>
      focusOf({
        scores: [score('2026-06-08', now), score('2026-06-09', now)],
        previousScores: lastWeek,
      });

    expect(change(74)).toMatchObject({
      headline: '74',
      headlineLabel: 'Avg',
      change: 6,
      detail: '+6 vs last week',
    });
    expect(change(60).detail).toBe('−8 vs last week');
    expect(change(68).detail).toBe('Same as last week');
  });

  it('compares nothing with one day, on either side', () => {
    const two = [score('2026-06-08', 74), score('2026-06-09', 74)];
    const one = [score('2026-06-02', 50)];
    expect(focusOf({ scores: two, previousScores: one })).toMatchObject({
      change: null,
      detail: 'From 2 scored days',
    });
    expect(
      focusOf({ scores: two.slice(1), previousScores: [...one, ...one] }),
    ).toMatchObject({ change: null, detail: 'From 1 scored day' });
  });

  it('does not report the formula letting go as an improvement', () => {
    const early = focusOf({
      scores: [
        settling('2026-06-08', 55, 1 / 7),
        settling('2026-06-09', 60, 2 / 7),
      ],
    });
    // The latest score, which is what the arc shows: one number, and not an
    // average of two held-down ones.
    expect(early).toMatchObject({
      headline: '60',
      headlineLabel: 'Latest',
      average: null,
      change: null,
    });
    // Each of those days' own bar is marked, so the chart draws it darker, and
    // none of them is the best day.
    expect(early.slots.filter(slot => slot.isSettling)).toHaveLength(2);
    expect(early.slots.some(slot => slot.isBest)).toBe(false);
  });

  it('leaves a gap for a score with no day of data behind it', () => {
    const { slots, scoredCount } = focusOf({
      scores: [
        {
          ...score('2026-06-08', 50),
          breakdown: { daysOfData: 0, warmUpFactor: 0, rawValue: 19 },
        },
        score(TODAY, 64),
      ],
    });
    expect(scoredCount).toBe(1);
    expect(slots[0].score).toBeNull();
  });

  it('leaves settling days out of the average and the comparison', () => {
    const later = focusOf({
      scores: [
        settling('2026-06-08', 55, 1 / 7),
        score('2026-06-09', 80),
        score(TODAY, 86),
      ],
      previousScores: [
        settling('2026-06-04', 51, 1 / 7),
        settling('2026-06-05', 53, 2 / 7),
      ],
    });
    expect(later).toMatchObject({ average: 83, change: null });
  });
});

describe('trigger patterns', () => {
  it('distinguishes "no check-ins" from "check-ins but no tags"', () => {
    expect(deriveStatistics(EMPTY).triggers).toMatchObject({
      rows: [],
      top: 'No check-ins yet',
    });
    expect(
      deriveStatistics({
        ...EMPTY,
        triggerSummary: { ...EMPTY.triggerSummary, entryCount: 3 },
      }).triggers,
    ).toMatchObject({
      rows: [],
      top: 'None tagged',
      basis: 'From 3 check-ins',
    });
  });

  it('ranks triggers and scales bars against the most frequent', () => {
    const { triggers } = deriveStatistics({
      ...EMPTY,
      triggerSummary: {
        entryCount: 10,
        taggedEntryCount: 8,
        averageUrgeIntensity: 2.5,
        topTriggers: [
          { trigger: 'Stress', count: 6 },
          { trigger: 'Tired', count: 3 },
          { trigger: 'Boredom', count: 1 },
        ],
      },
    });
    expect(triggers.top).toBe('Stress');
    expect(triggers.basis).toBe('From 10 check-ins · average urge 2.5');
    expect(triggers.rows.map(r => r.share)).toEqual([1, 0.5, 1 / 6]);
  });
});

describe('time reclaimed', () => {
  it('is the focus time that was measured, and nothing more', () => {
    expect(
      deriveStatistics({
        ...EMPTY,
        focusTotal: { totalMs: 260 * 60_000, sessionCount: 9 },
      }).reclaimed,
    ).toEqual({
      value: '4h 20m',
      spoken: '4h 20m of focus time, from 9 sessions',
    });
  });
});

describe('days the routine was kept', () => {
  const at = (localDate: string) => new Date(`${localDate}T12:00:00`).getTime();
  const block = (over: Partial<RoutineBlock> = {}): RoutineBlock => ({
    id: 'a',
    label: 'Morning',
    kind: 'no_phone',
    startMinute: 420,
    endMinute: 480,
    daysOfWeek: EVERY_DAY,
    sortOrder: 0,
    isEnabled: true,
    createdAtMs: at('2026-06-01'),
    updatedAtMs: at('2026-06-01'),
    ...over,
  });
  const mark = (
    localDate: string,
    blockId = 'a',
    status: RoutineCompletion['status'] = 'done',
  ): RoutineCompletion => ({
    localDate,
    blockId,
    status,
    completedAtMs: 1,
    updatedAtMs: 1,
  });
  const kept = (blocks: RoutineBlock[], completions: RoutineCompletion[]) =>
    keptRoutineDays('2026-06-08', '2026-06-14', blocks, completions);

  it('needs every block that was due', () => {
    const both = [block(), block({ id: 'b' })];
    expect(kept(both, [mark('2026-06-08')])).toBe(0);
    expect(kept(both, [mark('2026-06-08'), mark('2026-06-08', 'b')])).toBe(1);
    // A skipped block was not done.
    expect(
      kept(both, [mark('2026-06-08'), mark('2026-06-08', 'b', 'skipped')]),
    ).toBe(0);
  });

  it('asks only for the blocks due on that weekday', () => {
    const mondayOnly = block({ id: 'b', daysOfWeek: 1 });
    expect(kept([block(), mondayOnly], [mark('2026-06-09')])).toBe(1);
  });

  it('does not count a day before a block existed against it', () => {
    const added = block({ id: 'b', createdAtMs: at('2026-06-10') });
    expect(kept([block(), added], [mark('2026-06-09')])).toBe(1);
    expect(kept([block(), added], [mark('2026-06-10')])).toBe(0);
  });

  it('does not turn a missed day into a kept one when the block is removed', () => {
    const removed = block({
      id: 'b',
      isEnabled: false,
      updatedAtMs: at('2026-06-10'),
    });
    expect(kept([block(), removed], [mark('2026-06-09')])).toBe(0);
    expect(kept([block(), removed], [mark('2026-06-11')])).toBe(1);
  });

  it('does not call an empty day kept, or a missing routine a zero', () => {
    expect(kept([], [])).toBe(0);
    expect(deriveStatistics(EMPTY).keptRoutine.value).toBe('No routine yet');
    expect(
      deriveStatistics({ ...EMPTY, blocks: [block()] }).keptRoutine.value,
    ).toBe('0 days');
  });
});
