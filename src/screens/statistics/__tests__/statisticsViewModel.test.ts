import type { StatisticsQueryResult } from '../statisticsViewModel';
import { deriveStatistics } from '../statisticsViewModel';

const EMPTY: StatisticsQueryResult = {
  rangeDays: 7,
  from: '2026-06-09',
  to: '2026-06-15',
  scores: [],
  averageScore: null,
  triggerSummary: {
    entryCount: 0,
    taggedEntryCount: 0,
    averageUrgeIntensity: null,
    topTriggers: [],
  },
  focusTotal: { totalMs: 0, sessionCount: 0 },
  attemptsTotal: 0,
  previousAttemptsTotal: 0,
  hasPreviousPeriodData: false,
};

const score = (localDate: string, value: number) => ({
  localDate,
  score: value,
  breakdown: {},
  computedAtMs: 0,
});

describe('focus trend', () => {
  it('reports empty when nothing is scored', () => {
    const { focus } = deriveStatistics(EMPTY);
    expect(focus.state).toBe('empty');
    expect(focus.latest).toBeNull();
    expect(focus.change).toBeNull();
    expect(focus.finding).toBe('No scores recorded yet');
    expect(focus.coverage).toBe('0 of 7 days scored');
  });

  it('refuses to chart a single point', () => {
    const { focus } = deriveStatistics({
      ...EMPTY,
      scores: [score('2026-06-12', 60)],
      averageScore: 60,
    });
    expect(focus.state).toBe('single');
    expect(focus.latest).toBe(60);
    expect(focus.change).toBeNull();
    expect(focus.finding).toContain('a trend needs two');
  });

  it('does not report the formula letting go as an improvement', () => {
    // Identical behaviour every day. The score climbs only because the warm-up
    // hold on it loosens.
    const day = (localDate: string, value: number, warmUpFactor: number) => ({
      ...score(localDate, value),
      breakdown: { rawValue: 85, breadthFactor: 1, warmUpFactor },
    });
    const { focus } = deriveStatistics({
      ...EMPTY,
      scores: [day('2026-06-10', 55, 1 / 7), day('2026-06-11', 60, 2 / 7)],
      averageScore: 57.5,
    });
    expect(focus.change).toBeNull();
    expect(focus.direction).toBeNull();
    expect(focus.finding).toBe('Still settling — too early for a trend');
    // Each settling day's own bar is marked, so the chart draws it in steel.
    expect(
      focus.slots.filter(slot => slot.isSettling).map(slot => slot.localDate),
    ).toEqual(['2026-06-10', '2026-06-11']);
    // The same band the Home hero shows, not a bare 60.
    expect(focus.latestLabel).toBe('60–85');

    // Once settled, it is measured from the first settled day, not the first.
    const later = deriveStatistics({
      ...EMPTY,
      scores: [
        day('2026-06-10', 55, 1 / 7),
        day('2026-06-14', 80, 1),
        day('2026-06-15', 85, 1),
      ],
      averageScore: 73,
    }).focus;
    expect(later.change).toBe(5);
    expect(later.latestLabel).toBe('85');
  });

  it('measures change from the first to the last scored day', () => {
    const { focus } = deriveStatistics({
      ...EMPTY,
      scores: [score('2026-06-10', 52), score('2026-06-15', 64)],
      averageScore: 58,
    });
    expect(focus.state).toBe('ready');
    expect(focus.change).toBe(12);
    expect(focus.direction).toBe('up');
    expect(focus.finding).toBe('Up 12 points');
    expect(focus.latest).toBe(64);
    expect(focus.best).toBe(64);
    expect(focus.coverage).toBe('2 of 7 days scored');
  });

  it('reports a decline and a flat run honestly', () => {
    expect(
      deriveStatistics({
        ...EMPTY,
        scores: [score('2026-06-10', 70), score('2026-06-15', 61)],
      }).focus.finding,
    ).toBe('Down 9 points');

    expect(
      deriveStatistics({
        ...EMPTY,
        scores: [score('2026-06-10', 70), score('2026-06-15', 70)],
      }).focus.finding,
    ).toBe('Holding steady');
  });

  it('singularises a one-point move', () => {
    expect(
      deriveStatistics({
        ...EMPTY,
        scores: [score('2026-06-10', 70), score('2026-06-15', 71)],
      }).focus.finding,
    ).toBe('Up 1 point');
  });

  it('emits one slot per calendar day, with gaps as null not zero', () => {
    const { focus } = deriveStatistics({
      ...EMPTY,
      scores: [score('2026-06-10', 52), score('2026-06-15', 64)],
    });

    expect(focus.slots).toHaveLength(7);
    expect(focus.slots.map(s => s.localDate)).toEqual([
      '2026-06-09',
      '2026-06-10',
      '2026-06-11',
      '2026-06-12',
      '2026-06-13',
      '2026-06-14',
      '2026-06-15',
    ]);
    // A day with no score must be null — never 0, which would be a real score.
    expect(focus.slots[0].score).toBeNull();
    expect(focus.slots[1].score).toBe(52);
    expect(focus.slots[2].score).toBeNull();
    expect(focus.slots[6].score).toBe(64);
    // Exactly one slot is marked latest, and it is the last SCORED day.
    expect(focus.slots.filter(s => s.isLatest)).toHaveLength(1);
    expect(focus.slots.find(s => s.isLatest)?.localDate).toBe('2026-06-15');
  });

  it('keeps a genuine zero score distinct from a missing day', () => {
    const { focus } = deriveStatistics({
      ...EMPTY,
      scores: [score('2026-06-10', 0), score('2026-06-15', 40)],
    });
    expect(focus.slots[1].score).toBe(0);
    expect(focus.state).toBe('ready');
  });
});

describe('trigger patterns', () => {
  it('is empty with no check-ins', () => {
    const { triggers } = deriveStatistics(EMPTY);
    expect(triggers.state).toBe('empty');
    expect(triggers.finding).toBe('No check-ins in this range');
  });

  it('distinguishes "no check-ins" from "check-ins but no tags"', () => {
    const { triggers } = deriveStatistics({
      ...EMPTY,
      triggerSummary: {
        entryCount: 3,
        taggedEntryCount: 0,
        averageUrgeIntensity: 2,
        topTriggers: [],
      },
    });
    expect(triggers.state).toBe('empty');
    expect(triggers.finding).toBe('No triggers tagged yet');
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
    expect(triggers.state).toBe('ready');
    expect(triggers.finding).toBe('Stress comes up most');
    expect(triggers.rows.map(r => r.share)).toEqual([1, 0.5, 1 / 6]);
  });
});

describe('time reclaimed', () => {
  it('is empty with no sessions', () => {
    const { reclaimedFocus } = deriveStatistics(EMPTY);
    expect(reclaimedFocus.state).toBe('empty');
    expect(reclaimedFocus.totalMs).toBe(0);
  });

  it('averages focus time across every day in the range, not just active ones', () => {
    const { reclaimedFocus } = deriveStatistics({
      ...EMPTY,
      focusTotal: { totalMs: 7 * 60 * 60_000, sessionCount: 14 },
    });
    expect(reclaimedFocus.state).toBe('ready');
    expect(reclaimedFocus.perDayMs).toBe(60 * 60_000); // 7h over 7 days
  });

  it('claims no delta without a comparable previous period', () => {
    const { reclaimedAttempts } = deriveStatistics({
      ...EMPTY,
      attemptsTotal: 12,
      previousAttemptsTotal: 0,
      hasPreviousPeriodData: false,
    });
    expect(reclaimedAttempts.count).toBe(12);
    expect(reclaimedAttempts.change).toBeNull();
    expect(reclaimedAttempts.hasComparison).toBe(false);
  });

  it('reports a drop in blocked opens as a negative change', () => {
    const { reclaimedAttempts } = deriveStatistics({
      ...EMPTY,
      attemptsTotal: 9,
      previousAttemptsTotal: 27,
      hasPreviousPeriodData: true,
    });
    expect(reclaimedAttempts.change).toBe(-18);
    expect(reclaimedAttempts.direction).toBe('down');
    expect(reclaimedAttempts.hasComparison).toBe(true);
  });
});
