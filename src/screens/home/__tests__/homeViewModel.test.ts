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
  scoredDays: 0,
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

/** A score as the engine stores it after `daysOfData` days. */
const scoreAfter = (
  localDate: string,
  value: number,
  daysOfData: number,
): FocusScoreRecord => ({
  localDate,
  score: value,
  breakdown: { warmUpFactor: Math.min(1, daysOfData / 7), daysOfData },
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
    expect(model.focus).toEqual({
      state: 'none',
      score: null,
      daysOfData: 0,
      justSettled: false,
      note: null,
      spoken: 'No focus score yet.',
    });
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
    expect(model.hasCheckIn).toBe(false);
    expect(model.focusTime).toBeNull();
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
      deriveHomeViewModel({ ...EMPTY, journalToday: JOURNAL }).hasCheckIn,
    ).toBe(true);
  });

  it('reports focus time once there is some', () => {
    const focusTime = (focusTodayMs: number) =>
      deriveHomeViewModel({ ...EMPTY, focusTodayMs }).focusTime;

    expect(focusTime(32 * 60_000)).toBe('32 min');
    expect(focusTime(95 * 60_000)).toBe('1h 35m');
    // Under half a minute rounds to nothing rather than "0 min".
    expect(focusTime(400)).toBeNull();
  });
});

describe('calibration', () => {
  const YESTERDAY = '2026-06-14';
  const DAY_BEFORE = '2026-06-13';
  const focusOf = (...scoreSeries: FocusScoreRecord[]) =>
    deriveHomeViewModel({ ...EMPTY, scoreSeries }).focus;

  it('treats a stored score with no day of data as no score', () => {
    // The engine can store its starting point before anything was recorded. It
    // used to reach the screen as "19–50" over "0 days of data".
    expect(focusOf(scoreAfter(TODAY, 50, 0))).toMatchObject({
      state: 'none',
      score: null,
      daysOfData: 0,
    });
  });

  it('calibrates for three days and settles on the fourth', () => {
    const states = [0, 1, 2, 3, 4, 5, 7, 20].map(
      days => focusOf(scoreAfter(TODAY, 60, days)).state,
    );
    expect(states).toEqual([
      'none',
      'calibrating',
      'calibrating',
      'calibrating',
      'settled',
      'settled',
      'settled',
      'settled',
    ]);
  });

  it('gives one provisional number while it does, and says it is one', () => {
    expect(focusOf(scoreAfter(TODAY, 57, 2))).toEqual({
      state: 'calibrating',
      score: 57,
      daysOfData: 2,
      justSettled: false,
      note: null,
      spoken: 'Focus score so far, 57 out of 100.',
    });
    expect(focusOf(scoreAfter(YESTERDAY, 57, 2)).spoken).toBe(
      'Focus score so far, 57 out of 100. From yesterday.',
    );
  });

  it('treats a score from before the count was stored as settled', () => {
    expect(focusOf(score(TODAY, 62))).toMatchObject({
      state: 'settled',
      spoken: 'Focus score holding at 62 out of 100.',
    });
  });

  it('works the count out of the warm-up factor when that is all there is', () => {
    expect(
      focusOf({ ...score(TODAY, 57), breakdown: { warmUpFactor: 2 / 7 } }),
    ).toMatchObject({ state: 'calibrating', daysOfData: 2 });
  });

  it('lights up on the day calibration ends, and on no other', () => {
    const lights = (...series: FocusScoreRecord[]) =>
      focusOf(...series).justSettled;

    expect(lights(scoreAfter(YESTERDAY, 60, 3), scoreAfter(TODAY, 66, 4))).toBe(
      true,
    );
    // Still calibrating, settled before today, and the morning after.
    expect(lights(scoreAfter(YESTERDAY, 58, 2), scoreAfter(TODAY, 60, 3))).toBe(
      false,
    );
    expect(lights(scoreAfter(YESTERDAY, 66, 4), scoreAfter(TODAY, 68, 5))).toBe(
      false,
    );
    expect(
      lights(scoreAfter(DAY_BEFORE, 60, 3), scoreAfter(YESTERDAY, 66, 4)),
    ).toBe(false);
    // Nothing grey came before it.
    expect(lights(scoreAfter(TODAY, 66, 4))).toBe(false);
    // And never the other way.
    expect(lights(scoreAfter(YESTERDAY, 66, 4), scoreAfter(TODAY, 60, 3))).toBe(
      false,
    );
  });
});

describe('this week', () => {
  it('waits for two scored days', () => {
    const hasTrends = (scoredDays: number) =>
      deriveHomeViewModel({ ...EMPTY, scoredDays }).hasTrends;
    expect([0, 1, 2, 30].map(hasTrends)).toEqual([false, false, true, true]);
  });
});
