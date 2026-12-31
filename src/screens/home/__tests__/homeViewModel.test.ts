import {
  EVERY_DAY,
  type FocusScoreRecord,
  type JournalEntry,
  type RoutineBlock,
  type RoutineCompletion,
} from '../../../data/models';
import { deriveHomeViewModel, type HomeDataInput } from '../homeViewModel';

const TODAY = '2026-06-15';

const EMPTY: HomeDataInput = {
  today: TODAY,
  nowMinute: 11 * 60 + 12,
  scoreSeries: [],
  blocks: [],
  hasRoutine: false,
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

const JOURNAL: JournalEntry = {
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

describe('the date', () => {
  it('is short on screen and in full for a screen reader', () => {
    const model = deriveHomeViewModel(EMPTY);
    expect(model.dateLabel).toBe('Mon 15 Jun');
    expect(model.dateSpoken).toBe('Monday 15 June');
  });
});

describe('a brand-new install', () => {
  const model = deriveHomeViewModel(EMPTY);

  it('has no score and says so', () => {
    expect(model.focus.score).toBeNull();
    expect(model.focus.scoreRange).toBeNull();
    expect(model.focus.note).toBeNull();
    expect(model.focus.spoken).toBe('Focus score not calculated yet.');
  });

  it('reports no routine rather than a completed one', () => {
    // "0 of 0 done" would otherwise read as "Routine complete".
    expect(model.routine).toEqual({
      state: 'none',
      done: 0,
      total: 0,
      segments: [],
    });
  });

  it('reports blocking as not set up', () => {
    expect(model.blocker.isEnforcing).toBe(false);
  });

  it('claims no check-in and no focus time', () => {
    expect(model.checkIn).toBe('Not yet today');
    expect(model.focusTime).toBe('None yet today');
  });

  it('points at the first thing to do', () => {
    expect(model.nudge).toEqual([
      'Set up your routine to begin.',
      'The arc fills as the week does.',
    ]);
  });

  it('produces no NaN anywhere', () => {
    const numbers = JSON.stringify(model, (_key, value) =>
      typeof value === 'number' && Number.isNaN(value) ? 'NaN' : value,
    );
    expect(numbers).not.toContain('NaN');
  });
});

describe('focus score', () => {
  it('names the day when the score is not from today', () => {
    // Every morning starts like this: nothing scored yet, yesterday on screen.
    const noteFor = (days: string[]) =>
      deriveHomeViewModel({
        ...EMPTY,
        scoreSeries: days.map(day => score(day, 70)),
      }).focus.note;

    expect(noteFor(['2026-06-13', '2026-06-14'])).toBe('From yesterday');
    expect(noteFor(['2026-06-11', '2026-06-12'])).toBe('From 12 Jun');
    expect(noteFor(['2026-06-14', '2026-06-15'])).toBeNull();
  });

  it('reads the latest scored day, whatever order the rows arrive in', () => {
    const { focus } = deriveHomeViewModel({
      ...EMPTY,
      scoreSeries: [score('2026-06-13', 58), score('2026-06-10', 44)],
    });
    expect(focus.score).toBe(58);
  });

  it('keeps a genuine zero distinct from no score', () => {
    const { focus } = deriveHomeViewModel({
      ...EMPTY,
      scoreSeries: [score(TODAY, 0)],
    });
    expect(focus.score).toBe(0);
    expect(focus.spoken).toBe('Focus score holding at 0 out of 100.');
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
      hasRoutine: true,
    });
    expect(blocker.isEnforcing).toBe(false);
  });
});

describe('routine progress', () => {
  it('counts completions and marks the block happening now', () => {
    const { routine, nudge } = deriveHomeViewModel({
      ...EMPTY,
      hasRoutine: true,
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

    expect(routine).toMatchObject({ state: 'ready', done: 1, total: 2 });
    expect(routine.segments.map(s => s.status)).toEqual(['done', 'active']);
    expect(nudge).toEqual([
      'One routine block left today.',
      'Deep work is on now.',
    ]);
  });

  it('never calls a block that has ended next', () => {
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
    const nudgeAt = (nowMinute: number) =>
      deriveHomeViewModel({ ...EMPTY, hasRoutine: true, blocks, nowMinute })
        .nudge;

    expect(nudgeAt(400)).toEqual([
      'Three routine blocks left today.',
      'Morning at 07:00.',
    ]);
    expect(nudgeAt(480)).toEqual([
      'Two routine blocks left today.',
      'Deep work at 10:00.',
    ]);
    expect(nudgeAt(720)[1]).toBe('Morning at 21:30.');
    // Over and never ticked. It does not say they were missed.
    expect(nudgeAt(1350)[0]).toBe('Three routine blocks not marked.');
  });

  it('has nothing left once everything is done', () => {
    const { routine, nudge } = deriveHomeViewModel({
      ...EMPTY,
      hasRoutine: true,
      blocks: [block({ id: 'a' })],
      completions: [completion('a')],
    });
    expect(routine).toMatchObject({ state: 'ready', done: 1, total: 1 });
    expect(nudge).toEqual([
      'Nothing left in your routine today.',
      'No check-in yet today.',
    ]);
  });

  it('tells a day off apart from no routine at all', () => {
    const offToday = deriveHomeViewModel({ ...EMPTY, hasRoutine: true });
    expect(offToday.routine.state).toBe('off-today');
    expect(offToday.nudge[0]).toBe('No routine blocks today.');
  });

  it('ignores disabled blocks', () => {
    const { routine } = deriveHomeViewModel({
      ...EMPTY,
      blocks: [block({ id: 'a', isEnabled: false })],
    });
    expect(routine.state).toBe('none');
    expect(routine.total).toBe(0);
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

describe('focus time and check-in', () => {
  it('acknowledges a check-in', () => {
    expect(
      deriveHomeViewModel({ ...EMPTY, journalToday: JOURNAL }).checkIn,
    ).toBe('Logged');
  });

  it('reports focus time once there is some', () => {
    const focusTime = (focusTodayMs: number) =>
      deriveHomeViewModel({ ...EMPTY, focusTodayMs }).focusTime;

    expect(focusTime(32 * 60_000)).toBe('32 min');
    expect(focusTime(95 * 60_000)).toBe('1h 35m');
    // Under half a minute rounds to nothing rather than "0 min".
    expect(focusTime(400)).toBe('None yet today');
  });
});

describe('the Focus Score warm-up', () => {
  it('says the score is still settling, and how much data it rests on', () => {
    const focusFor = (record: FocusScoreRecord) =>
      deriveHomeViewModel({ ...EMPTY, scoreSeries: [record] }).focus;

    expect(focusFor(warmingScore(TODAY, 57, 1))).toMatchObject({
      score: 57,
      isWarmingUp: true,
      daysOfData: 1,
      note: '1 day of data',
    });
    expect(focusFor(warmingScore(TODAY, 71, 3)).note).toBe('3 days of data');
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
    expect(focus.note).toBeNull();
    expect(focus.spoken).toBe('Focus score holding at 62 out of 100.');
  });

  it('reads the band, the day and the basis aloud, and no percentage', () => {
    const { focus } = deriveHomeViewModel({
      ...EMPTY,
      scoreSeries: [
        {
          ...warmingScore('2026-06-14', 54, 1),
          breakdown: {
            warmUpFactor: 1 / 7,
            breadthFactor: 1,
            rawValue: 81,
            daysOfData: 1,
          },
        },
      ],
    });
    expect(focus.note).toBe('From yesterday');
    expect(focus.spoken).toBe(
      'Focus score settling, between 54 and 81 out of 100. From yesterday. ' +
        '1 day of data. Reads as one number after about a week.',
    );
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
