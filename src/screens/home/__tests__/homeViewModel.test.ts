import {
  EVERY_DAY,
  type FocusScoreRecord,
  type JournalEntry,
  type RoutineBlock,
  type RoutineCompletion,
} from '../../../data/models';
import {
  deriveHomeViewModel,
  formatDateLabel,
  formatDuration,
  formatTimeOfDay,
  type HomeDataInput,
} from '../homeViewModel';

const TODAY = '2026-06-15';
const FROM = '2026-06-02'; // 14-day window ending today

const EMPTY: HomeDataInput = {
  today: TODAY,
  from: FROM,
  nowMinute: 11 * 60 + 12,
  scoreSeries: [],
  blocks: [],
  completions: [],
  focusTodayMs: 0,
  journalToday: null,
};

const score = (localDate: string, value: number): FocusScoreRecord => ({
  localDate,
  score: value,
  breakdown: {},
  computedAtMs: 0,
});

/** A score the engine was still warming up on, as it is actually stored. */
const warmingScore = (
  localDate: string,
  value: number,
  daysOfData: number,
): FocusScoreRecord => ({
  localDate,
  score: value,
  breakdown: { warmUpFactor: daysOfData / 7, daysOfData },
  computedAtMs: 0,
});

const block = (over: Partial<RoutineBlock> = {}): RoutineBlock => ({
  id: 'rb_1',
  label: 'Morning',
  kind: 'no_phone',
  startMinute: 7 * 60,
  endMinute: 8 * 60,
  daysOfWeek: EVERY_DAY,
  sortOrder: 0,
  isEnabled: true,
  createdAtMs: 0,
  updatedAtMs: 0,
  ...over,
});

const completion = (blockId: string): RoutineCompletion => ({
  localDate: TODAY,
  blockId,
  status: 'done',
  completedAtMs: 1,
  updatedAtMs: 1,
});

describe('formatters', () => {
  it('still format dates, times and durations', () => {
    expect(formatDateLabel(TODAY)).toBe('Monday 15 June');
    expect(formatTimeOfDay(21 * 60 + 40)).toBe('21:40');
    expect(formatDuration(95)).toBe('1h 35m');
  });
});

describe('a brand-new install', () => {
  const model = deriveHomeViewModel(EMPTY);

  it('has no score and says so', () => {
    expect(model.focus.score).toBeNull();
    expect(model.focus.trend).toBeNull();
    expect(model.focus.hasTrend).toBe(false);
    expect(model.focus.rangeLabel).toBe('No score yet');
  });

  it('still produces a full sparkline window, entirely of gaps', () => {
    expect(model.focus.sparkline).toHaveLength(14);
    expect(model.focus.sparkline.every(point => point.score === null)).toBe(
      true,
    );
    // Nothing is marked current when nothing is scored.
    expect(model.focus.sparkline.some(point => point.isCurrent)).toBe(false);
  });

  it('reports no routine rather than a completed one', () => {
    // "0 of 0 done" would otherwise read as "Routine complete".
    expect(model.routine.state).toBe('none');
    expect(model.routine.total).toBe(0);
    expect(model.routine.done).toBe(0);
    expect(model.routine.upNextLabel).toBeNull();
  });

  it('reports blocking as not set up', () => {
    expect(model.blocker.isEnforcing).toBe(false);
  });

  it('invites the first check-in and reports no listening time', () => {
    expect(model.quick.journalDone).toBe(false);
    expect(model.quick.journalCaption).toBe('Not checked in');
    expect(model.quick.soundwavesCaption).toBe('Nothing played yet');
  });

  it('produces no NaN anywhere', () => {
    expect(JSON.stringify(model)).not.toContain('null,"delta":NaN');
    for (const value of Object.values(model.routine)) {
      if (typeof value === 'number') {
        expect(Number.isNaN(value)).toBe(false);
      }
    }
  });
});

describe('focus score', () => {
  it('names the day when the score is not from today', () => {
    // Every morning starts like this: nothing scored yet, yesterday on screen.
    const footnoteFor = (today: string, days: string[]) =>
      deriveHomeViewModel({
        ...EMPTY,
        today,
        from: '2026-06-01',
        scoreSeries: days.map(day => score(day, 70)),
      }).focus.footnote;

    expect(footnoteFor('2026-06-15', ['2026-06-13', '2026-06-14'])).toBe(
      'From yesterday.',
    );
    expect(footnoteFor('2026-06-15', ['2026-06-11', '2026-06-12'])).toBe(
      'From Friday 12 June.',
    );
    expect(footnoteFor('2026-06-15', ['2026-06-14', '2026-06-15'])).toBeNull();
  });

  it('does not compare yesterday with yesterday before today has a score', () => {
    const { focus } = deriveHomeViewModel({
      ...EMPTY,
      today: '2026-06-15',
      from: '2026-06-01',
      scoreSeries: [score('2026-06-13', 70), score('2026-06-14', 61)],
    });
    expect(focus.footnote).toBe('From yesterday.');
    expect(focus.trend).toMatchObject({
      delta: 9,
      comparisonLabel: 'vs previous',
    });
  });

  it('shows a single score but refuses to call it a trend', () => {
    const { focus } = deriveHomeViewModel({
      ...EMPTY,
      scoreSeries: [score('2026-06-12', 61)],
    });
    expect(focus.score).toBe(61);
    expect(focus.trend).toBeNull();
    expect(focus.hasTrend).toBe(false);
    expect(focus.rangeLabel).toBe('Focus index · of 100');
    expect(focus.footnote).toContain('One day scored — a trend needs two.');
  });

  it('reads the latest score and the change from the one before it', () => {
    const { focus } = deriveHomeViewModel({
      ...EMPTY,
      scoreSeries: [score('2026-06-14', 70), score(TODAY, 74)],
    });
    expect(focus.score).toBe(74);
    expect(focus.hasTrend).toBe(true);
    expect(focus.trend).toEqual({
      direction: 'up',
      delta: 4,
      comparisonLabel: 'vs yesterday',
    });
    expect(focus.rangeLabel).toBe('Focus index · of 100');
    expect(focus.footnote).toBeNull();
  });

  it('does not claim "yesterday" when the previous score is older', () => {
    const { focus } = deriveHomeViewModel({
      ...EMPTY,
      scoreSeries: [score('2026-06-05', 50), score(TODAY, 62)],
    });
    expect(focus.trend).toEqual({
      direction: 'up',
      delta: 12,
      comparisonLabel: 'vs previous',
    });
  });

  it('uses the latest scored day even when today has no score', () => {
    const { focus } = deriveHomeViewModel({
      ...EMPTY,
      scoreSeries: [score('2026-06-10', 44), score('2026-06-13', 58)],
    });
    expect(focus.score).toBe(58);
    expect(focus.sparkline.find(point => point.isCurrent)?.localDate).toBe(
      '2026-06-13',
    );
  });

  it('keeps a genuine zero distinct from a missing day', () => {
    const { focus } = deriveHomeViewModel({
      ...EMPTY,
      scoreSeries: [score('2026-06-13', 0), score(TODAY, 20)],
    });
    const byDate = new Map(
      focus.sparkline.map(point => [point.localDate, point.score]),
    );
    expect(byDate.get('2026-06-13')).toBe(0);
    expect(byDate.get('2026-06-12')).toBeNull();
  });

  it('reports a decline and a flat run', () => {
    expect(
      deriveHomeViewModel({
        ...EMPTY,
        scoreSeries: [score('2026-06-14', 70), score(TODAY, 61)],
      }).focus.trend,
    ).toMatchObject({ direction: 'down', delta: 9 });

    expect(
      deriveHomeViewModel({
        ...EMPTY,
        scoreSeries: [score('2026-06-14', 70), score(TODAY, 70)],
      }).focus.trend,
    ).toMatchObject({ direction: 'flat', delta: 0 });
  });
});

describe('blocking status', () => {
  it('is never enforcing, even when a routine window covers right now', () => {
    // The old shell inferred "BLOCKING ACTIVE" from exactly this, which would
    // tell the user apps were withheld while nothing was withheld.
    const { blocker } = deriveHomeViewModel({
      ...EMPTY,
      nowMinute: 7 * 60 + 30,
      blocks: [block({ startMinute: 7 * 60, endMinute: 8 * 60 })],
    });
    expect(blocker.isEnforcing).toBe(false);
  });
});

describe('routine progress', () => {
  it('counts completions and marks the block happening now', () => {
    const { routine } = deriveHomeViewModel({
      ...EMPTY,
      nowMinute: 10 * 60 + 30,
      blocks: [
        block({ id: 'a', label: 'Morning' }),
        block({
          id: 'b',
          label: 'Deep work',
          sortOrder: 1,
          startMinute: 10 * 60,
          endMinute: 12 * 60,
        }),
      ],
      completions: [completion('a')],
    });

    expect(routine.state).toBe('ready');
    expect(routine.done).toBe(1);
    expect(routine.total).toBe(2);
    expect(routine.segments.map(s => s.status)).toEqual(['done', 'active']);
    expect(routine.upNextLabel).toBe('Deep work · 10:00');
  });

  it('never calls a block that has ended up next', () => {
    // 'late' was added first, so list order and time order disagree.
    const blocks = [
      block({ id: 'late', sortOrder: 0, startMinute: 1290, endMinute: 1350 }),
      block({ id: 'early', sortOrder: 1, startMinute: 420, endMinute: 480 }),
      block({
        id: 'mid',
        label: 'Deep work',
        sortOrder: 2,
        startMinute: 600,
        endMinute: 720,
      }),
    ];
    const routineAt = (nowMinute: number) =>
      deriveHomeViewModel({ ...EMPTY, blocks, nowMinute }).routine;

    expect(routineAt(479).upNextLabel).toContain('07:00');
    expect(routineAt(480)).toMatchObject({
      upNextLabel: 'Deep work · 10:00',
      unmarkedPast: 1,
    });
    expect(routineAt(720).upNextLabel).toContain('21:30');
    expect(routineAt(1350)).toMatchObject({
      upNextLabel: null,
      unmarkedPast: 3,
    });
  });

  it('has no up-next once everything is done', () => {
    const { routine } = deriveHomeViewModel({
      ...EMPTY,
      blocks: [block({ id: 'a' })],
      completions: [completion('a')],
    });
    expect(routine.state).toBe('ready');
    expect(routine.done).toBe(1);
    expect(routine.upNextLabel).toBeNull();
    expect(routine.unmarkedPast).toBe(0);
  });

  it('ignores disabled blocks', () => {
    const { routine } = deriveHomeViewModel({
      ...EMPTY,
      blocks: [block({ id: 'a', isEnabled: false })],
    });
    expect(routine.state).toBe('none');
  });

  it('does not count skipped or missed as done', () => {
    const { routine } = deriveHomeViewModel({
      ...EMPTY,
      blocks: [block({ id: 'a' })],
      completions: [{ ...completion('a'), status: 'skipped' }],
    });
    expect(routine.done).toBe(0);
    expect(routine.segments[0].status).toBe('skipped');
  });
});

describe('quick entries', () => {
  it('acknowledges a check-in', () => {
    const journalToday: JournalEntry = {
      localDate: TODAY,
      mood: 4,
      focusRating: 4,
      urgeIntensity: 1,
      triggers: [],
      note: null,
      recordedAtMs: 0,
      timeZone: 'UTC',
      utcOffsetMinutes: 0,
      updatedAtMs: 0,
    };
    const { quick } = deriveHomeViewModel({ ...EMPTY, journalToday });
    expect(quick.journalDone).toBe(true);
    expect(quick.journalCaption).toBe('Checked in');
  });

  it('reports listening time once there is some', () => {
    expect(
      deriveHomeViewModel({ ...EMPTY, focusTodayMs: 50 * 60_000 }).quick
        .soundwavesCaption,
    ).toBe('50 min today');
  });

  it('rounds sub-minute listening time to nothing rather than "0 min"', () => {
    expect(
      deriveHomeViewModel({ ...EMPTY, focusTodayMs: 400 }).quick
        .soundwavesCaption,
    ).toBe('Nothing played yet');
  });
});

describe('the Focus Score warm-up', () => {
  it('says the score is still settling, and how much data it rests on', () => {
    const { focus } = deriveHomeViewModel({
      ...EMPTY,
      scoreSeries: [warmingScore(TODAY, 57, 1)],
    });

    expect(focus.score).toBe(57);
    expect(focus.isWarmingUp).toBe(true);
    expect(focus.daysOfData).toBe(1);
    expect(focus.rangeLabel).toBe('1 day of data');
  });

  it('pluralises the day count', () => {
    const { focus } = deriveHomeViewModel({
      ...EMPTY,
      scoreSeries: [warmingScore(TODAY, 71, 3)],
    });

    expect(focus.rangeLabel).toBe('3 days of data');
  });

  it('claims no trend between two warming-up days', () => {
    // Identical behaviour on both days still moves the number, because the
    // warm-up pull weakens. Reporting that as "up 7" would be inventing
    // improvement out of the formula.
    const { focus } = deriveHomeViewModel({
      ...EMPTY,
      scoreSeries: [
        warmingScore('2026-06-14', 57, 1),
        warmingScore(TODAY, 64, 2),
      ],
    });

    expect(focus.trend).toBeNull();
    expect(focus.hasTrend).toBe(false);
    expect(focus.isWarmingUp).toBe(true);
  });

  it('claims no trend when only the older day was still warming up', () => {
    const { focus } = deriveHomeViewModel({
      ...EMPTY,
      scoreSeries: [warmingScore('2026-06-14', 86, 6), score(TODAY, 90)],
    });

    expect(focus.trend).toBeNull();
  });

  it('reports a trend once both days are at full strength', () => {
    const { focus } = deriveHomeViewModel({
      ...EMPTY,
      scoreSeries: [score('2026-06-14', 80), score(TODAY, 90)],
    });

    expect(focus.isWarmingUp).toBe(false);
    expect(focus.trend).toEqual({
      direction: 'up',
      delta: 10,
      comparisonLabel: 'vs yesterday',
    });
    expect(focus.rangeLabel).toBe('Focus index · of 100');
    expect(focus.footnote).toBeNull();
  });

  it('treats a score with no warm-up data as settled, not as warming up', () => {
    // Scores written before the engine recorded a warm-up factor, and any
    // future score that omits it, must not all read as provisional.
    const { focus } = deriveHomeViewModel({
      ...EMPTY,
      scoreSeries: [score(TODAY, 62)],
    });

    expect(focus.isWarmingUp).toBe(false);
    expect(focus.daysOfData).toBeNull();
    expect(focus.rangeLabel).toBe('Focus index · of 100');
    expect(focus.footnote).toBe('One day scored — a trend needs two.');
  });
});

/**
 * THE SETTLING RANGE.
 *
 * The range is derived from the warm-up arithmetic, not from a fixed spread.
 * These cases pin the derivation and the collapse; the formula that produces
 * the displayed score is tested in the engine's own suite.
 */
describe('the settling range', () => {
  const WARM_UP_DAYS = 7;

  /** Exactly what the engine does, so these records are not hand-waved. */
  const displayed = (raw: number, daysOfData: number, breadth = 1) =>
    Math.round(
      50 + (raw - 50) * Math.min(1, daysOfData / WARM_UP_DAYS) * breadth,
    );

  const settling = (
    raw: number,
    daysOfData: number,
    breadth = 1,
  ): FocusScoreRecord => ({
    localDate: TODAY,
    score: displayed(raw, daysOfData, breadth),
    breakdown: {
      warmUpFactor: Math.min(1, daysOfData / WARM_UP_DAYS),
      breadthFactor: breadth,
      rawValue: raw,
      daysOfData,
    },
    computedAtMs: 0,
  });

  const rangeFor = (record: FocusScoreRecord) =>
    deriveHomeViewModel({ ...EMPTY, scoreSeries: [record] }).focus.scoreRange;

  it('reads these on day one, for the designer', () => {
    // The spec illustrated the range as "43-57". That is the span of every
    // possible DISPLAYED value on day one, not one user's range, so it is not
    // preserved. These are the real day-one readings.
    const dayOne: [number, [number, number]][] = [
      [100, [57, 100]],
      [90, [56, 90]],
      [81, [54, 81]],
      [75, [54, 75]],
      [60, [51, 60]],
      [40, [40, 49]],
      [34, [34, 48]],
      [20, [20, 46]],
      [0, [0, 43]],
    ];
    for (const [raw, [low, high]] of dayOne) {
      expect({ raw, range: rangeFor(settling(raw, 1)) }).toEqual({
        raw,
        range: { low, high },
      });
    }
  });

  it('narrows every day rather than widening', () => {
    const widths = [1, 2, 3, 4, 5, 6].map(day => {
      const range = rangeFor(settling(81, day));
      return range === null ? -1 : range.high - range.low;
    });
    // Strictly decreasing: a range that grows as data accumulates would be
    // backwards, which is why this and not the other candidate shipped.
    for (let i = 1; i < widths.length; i += 1) {
      expect(widths[i]).toBeLessThan(widths[i - 1]);
    }
  });

  it('collapses to nothing on day seven, by arithmetic and not by staging', () => {
    const { focus } = deriveHomeViewModel({
      ...EMPTY,
      scoreSeries: [settling(81, 7)],
    });
    expect(focus.isWarmingUp).toBe(false);
    expect(focus.scoreRange).toBeNull();
    expect(focus.score).toBe(81);
  });

  it('plays the collapse on the day the range closes, and on no other', () => {
    const YESTERDAY = '2026-06-14';
    const dayBefore = '2026-06-13';
    const on = (localDate: string, record: FocusScoreRecord) => ({
      ...record,
      localDate,
    });
    const from = (scoreSeries: FocusScoreRecord[]) =>
      deriveHomeViewModel({ ...EMPTY, scoreSeries }).focus.settledFrom;

    // Yesterday's own range, from yesterday's own arithmetic.
    const last = on(YESTERDAY, settling(81, 6));
    expect(from([last, settling(81, 7)])).toEqual({ low: 77, high: 81 });

    // Still settling, already settled, and the morning after with no new score.
    expect(from([last, settling(81, 6)])).toBeNull();
    expect(from([on(YESTERDAY, settling(81, 7)), settling(81, 8)])).toBeNull();
    expect(
      from([on(dayBefore, settling(81, 6)), on(YESTERDAY, settling(81, 7))]),
    ).toBeNull();
    // Nothing to collapse from.
    expect(from([settling(81, 7)])).toBeNull();
  });

  it('holds a raw value of exactly 50 at a single number from day one', () => {
    // Nothing to resolve: there is no spread between 50 and 50. The state word
    // still says SETTLING, because the certainty claim has not changed.
    const { focus } = deriveHomeViewModel({
      ...EMPTY,
      scoreSeries: [settling(50, 1)],
    });
    expect(focus.isWarmingUp).toBe(true);
    expect(focus.scoreRange).toEqual({ low: 50, high: 50 });
  });

  it('narrows the range when breadth is partial, without closing it early', () => {
    // Breadth is a property of today's inputs, not of elapsed time, so it is
    // held fixed: the range spans what TIME could still change, nothing more.
    const range = rangeFor(settling(90, 1, 0.5));
    expect(range).not.toBeNull();
    // settledEquivalent = 50 + 40 x 0.5 = 70, displayed = round(50 + 40 x
    // (1/7) x 0.5) = 53.
    expect(range).toEqual({ low: 53, high: 70 });
  });

  it('shows no range at all once the engine reports no raw value', () => {
    expect(rangeFor(warmingScore(TODAY, 57, 1))).toBeNull();
  });
});
