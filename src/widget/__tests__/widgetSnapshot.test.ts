/**
 * The payload and its copy. Pure, so none of this needs a simulator.
 */
import {
  WIDGET_SNAPSHOT_VERSION,
  buildWidgetSnapshot,
  deriveNudge,
  type WidgetSnapshotInputs,
} from '../widgetSnapshot';

const base: WidgetSnapshotInputs = {
  localDate: '2026-12-08',
  score: 81,
  isProvisional: false,
  range: null,
  routineDone: 2,
  routineScheduled: 4,
  hasJournalToday: false,
  focusMinutesToday: 0,
  writtenAtMs: 1_765_200_000_000,
};

const inputs = (over: Partial<WidgetSnapshotInputs> = {}) => ({
  ...base,
  ...over,
});

describe('buildWidgetSnapshot', () => {
  it('stamps the version the Swift reader checks', () => {
    expect(buildWidgetSnapshot(inputs()).version).toBe(WIDGET_SNAPSHOT_VERSION);
  });

  it('carries only primitives and nulls, so Codable can decode it', () => {
    const snapshot = buildWidgetSnapshot(inputs());

    expect(Object.keys(snapshot).sort()).toEqual([
      'focusTime',
      'isProvisional',
      'localDate',
      'nudge',
      'range',
      'routine',
      'score',
      'version',
      'writtenAtMs',
    ]);
    expect(JSON.parse(JSON.stringify(snapshot))).toEqual(snapshot);
  });

  it('includes nothing private — no notes, triggers or history', () => {
    const serialised = JSON.stringify(buildWidgetSnapshot(inputs()));

    for (const field of ['note', 'trigger', 'mood', 'urge', 'session']) {
      expect(serialised.toLowerCase()).not.toContain(field);
    }
  });

  it('keeps the score null when nothing has been computed', () => {
    expect(buildWidgetSnapshot(inputs({ score: null })).score).toBeNull();
  });

  it('rounds a score to an integer', () => {
    expect(buildWidgetSnapshot(inputs({ score: 80.6 })).score).toBe(81);
  });

  it('omits routine progress when nothing is scheduled', () => {
    // Absent, not 0 of 0: a day with no routine is not a day with an unkept
    // one, and "0/0" on a home screen reads as failure.
    const snapshot = buildWidgetSnapshot(
      inputs({ routineScheduled: 0, routineDone: 0 }),
    );

    expect(snapshot.routine).toBeNull();
  });

  it('clamps done to the scheduled count', () => {
    // A block ticked and later removed can leave more completions than blocks.
    const snapshot = buildWidgetSnapshot(
      inputs({ routineDone: 9, routineScheduled: 4 }),
    );

    expect(snapshot.routine).toEqual({ done: 4, scheduled: 4 });
  });

  it('passes the provisional flag through', () => {
    expect(
      buildWidgetSnapshot(inputs({ isProvisional: true })).isProvisional,
    ).toBe(true);
  });

  it('carries the range while settling, and only then', () => {
    const range = { low: 43, high: 57 };
    expect(
      buildWidgetSnapshot(inputs({ isProvisional: true, range })).range,
    ).toEqual(range);
    expect(
      buildWidgetSnapshot(inputs({ isProvisional: false, range })).range,
    ).toBeNull();
  });

  it('sends one number as one number, not as a range of nothing', () => {
    const snapshot = buildWidgetSnapshot(
      inputs({ isProvisional: true, range: { low: 50, high: 50 } }),
    );
    expect(snapshot.range).toBeNull();
    expect(snapshot.isProvisional).toBe(true);
  });

  it('writes focus time the way the app does', () => {
    const time = (focusMinutesToday: number) =>
      buildWidgetSnapshot(inputs({ focusMinutesToday })).focusTime;
    expect(time(0)).toBe('0 min');
    expect(time(25)).toBe('25 min');
    expect(time(85)).toBe('1h 25m');
  });

  it('truncates the timestamp to whole milliseconds', () => {
    expect(
      buildWidgetSnapshot(inputs({ writtenAtMs: 1_765_200_000_000.7 }))
        .writtenAtMs,
    ).toBe(1_765_200_000_000);
  });
});

describe('deriveNudge', () => {
  it('asks a brand-new user to set up a routine', () => {
    expect(
      deriveNudge(
        inputs({
          routineScheduled: 0,
          routineDone: 0,
          hasJournalToday: false,
          focusMinutesToday: 0,
        }),
      ),
    ).toBe('Set up your routine to get started');
  });

  it('does not ask for setup once there is activity without a routine', () => {
    const nudge = deriveNudge(
      inputs({
        routineScheduled: 0,
        routineDone: 0,
        hasJournalToday: false,
        focusMinutesToday: 20,
      }),
    );

    expect(nudge).toBe('No check-in yet today');
  });

  it('counts the blocks left, singular and plural', () => {
    expect(deriveNudge(inputs({ routineDone: 3, routineScheduled: 4 }))).toBe(
      '1 routine block left today',
    );
    expect(deriveNudge(inputs({ routineDone: 1, routineScheduled: 4 }))).toBe(
      '3 routine blocks left today',
    );
  });

  it('moves on to the check-in once the routine is done', () => {
    expect(
      deriveNudge(
        inputs({
          routineDone: 4,
          routineScheduled: 4,
          hasJournalToday: false,
        }),
      ),
    ).toBe('Routine done — check in to finish the day');
  });

  it('says the day is complete when both are done', () => {
    expect(
      deriveNudge(
        inputs({ routineDone: 4, routineScheduled: 4, hasJournalToday: true }),
      ),
    ).toBe('Routine and check-in done');
  });

  it('acknowledges a check-in from a user with no routine', () => {
    expect(
      deriveNudge(
        inputs({
          routineScheduled: 0,
          routineDone: 0,
          hasJournalToday: true,
        }),
      ),
    ).toBe('Checked in for today');
  });

  it('never claims a negative count', () => {
    expect(
      deriveNudge(inputs({ routineDone: 9, routineScheduled: 4 })),
    ).not.toMatch(/-\d/);
  });

  it('stays short enough for a small widget', () => {
    const cases: Array<Partial<WidgetSnapshotInputs>> = [
      { routineScheduled: 0, routineDone: 0, focusMinutesToday: 0 },
      { routineDone: 0, routineScheduled: 12 },
      { routineDone: 4, routineScheduled: 4, hasJournalToday: false },
      { routineDone: 4, routineScheduled: 4, hasJournalToday: true },
      { routineScheduled: 0, routineDone: 0, hasJournalToday: true },
    ];

    for (const over of cases) {
      expect(deriveNudge(inputs(over)).length).toBeLessThanOrEqual(48);
    }
  });
});
