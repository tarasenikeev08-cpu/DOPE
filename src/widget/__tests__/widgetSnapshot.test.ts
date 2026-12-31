/**
 * The payload and its copy. Pure, so none of this needs a simulator.
 */
import {
  WIDGET_SNAPSHOT_VERSION,
  buildWidgetSnapshot,
  deriveNudges,
  type WidgetSnapshotInputs,
} from '../widgetSnapshot';

const block = (id: string, label: string, startMinute: number) => ({
  id,
  label,
  startMinute,
  endMinute: startMinute + 60,
});
const MORNING = block('a', 'No-phone morning', 7 * 60);
const WORK = block('b', 'Deep work', 14 * 60);
const WIND_DOWN = block('c', 'Wind-down', 21 * 60);

const base: WidgetSnapshotInputs = {
  localDate: '2026-12-08',
  score: 81,
  isProvisional: false,
  range: null,
  blocks: [MORNING, WORK, WIND_DOWN],
  doneIds: new Set(['a']),
  markedIds: new Set(['a']),
  hasRoutine: true,
  hasJournalToday: false,
  focusMinutesToday: 0,
  writtenAtMs: 1_765_200_000_000,
  nowMinute: 11 * 60,
};

const inputs = (over: Partial<WidgetSnapshotInputs> = {}) => ({
  ...base,
  ...over,
});

describe('buildWidgetSnapshot', () => {
  it('stamps the version the Swift reader checks', () => {
    expect(buildWidgetSnapshot(inputs()).version).toBe(WIDGET_SNAPSHOT_VERSION);
  });

  it('carries exactly the fields the Swift struct declares, all plain JSON', () => {
    const snapshot = buildWidgetSnapshot(inputs());

    expect(Object.keys(snapshot).sort()).toEqual([
      'focusTime',
      'isProvisional',
      'localDate',
      'nudges',
      'range',
      'routine',
      'score',
      'version',
      'writtenAtMs',
    ]);
    expect(JSON.parse(JSON.stringify(snapshot))).toEqual(snapshot);
  });

  it('includes nothing from the journal, and no history', () => {
    const serialised = JSON.stringify(buildWidgetSnapshot(inputs()));

    for (const field of ['note', 'trigger', 'mood', 'urge', 'session']) {
      expect(serialised.toLowerCase()).not.toContain(field);
    }
    // Block names are the user's own words. Only one still to come is shown.
    expect(serialised).toContain('Deep work');
    expect(serialised).not.toContain('No-phone morning');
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
    expect(buildWidgetSnapshot(inputs({ blocks: [] })).routine).toBeNull();
  });

  it('says which blocks are done, in the order Home shows them', () => {
    expect(
      buildWidgetSnapshot(inputs({ doneIds: new Set(['b', 'gone']) })).routine,
    ).toEqual({ done: [false, true, false] });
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

describe('deriveNudges', () => {
  const lines = (over: Partial<WidgetSnapshotInputs>) => {
    const [{ line, detail }] = deriveNudges(inputs(over));
    return [line, detail];
  };

  it('asks a brand-new user to set up a routine', () => {
    expect(lines({ blocks: [], hasRoutine: false, score: null })).toEqual([
      'Set up your routine to begin.',
      'The arc fills as the week does.',
    ]);
  });

  it('counts what is left, and names what is next', () => {
    expect(lines({})).toEqual([
      'Two blocks left today.',
      'Deep work at 14:00.',
    ]);
    expect(lines({ blocks: [MORNING, WORK] })[0]).toBe('One block left today.');
  });

  it('writes down every version of it the day has left', () => {
    // The app may not run again, and "at 14:00" is wrong at three.
    expect(deriveNudges(inputs())).toEqual([
      {
        fromMinute: 11 * 60,
        line: 'Two blocks left today.',
        detail: 'Deep work at 14:00.',
      },
      {
        fromMinute: 14 * 60,
        line: 'Two blocks left today.',
        detail: 'Deep work is on now.',
      },
      {
        fromMinute: 15 * 60,
        line: 'One block left today.',
        detail: 'Wind-down at 21:00.',
      },
      {
        fromMinute: 21 * 60,
        line: 'One block left today.',
        detail: 'Wind-down is on now.',
      },
      {
        // Two that nobody marked. Not "missed", which the app cannot know.
        fromMinute: 22 * 60,
        line: 'Two blocks not marked.',
        detail: 'No check-in yet today.',
      },
    ]);
  });

  it('is one line for the whole day when nothing can change it', () => {
    const all = new Set(['a', 'b', 'c']);
    expect(
      deriveNudges(
        inputs({ doneIds: all, markedIds: all, hasJournalToday: true }),
      ),
    ).toEqual([
      {
        fromMinute: 11 * 60,
        line: 'Nothing left today.',
        detail: 'Check-in logged.',
      },
    ]);
  });

  it('keeps the first line short enough for a medium widget', () => {
    const none = new Set<string>();
    for (const over of [
      { blocks: [], hasRoutine: false },
      { blocks: [] },
      { doneIds: none, markedIds: none },
      { nowMinute: 23 * 60 },
    ]) {
      expect(lines(over)[0]!.length).toBeLessThanOrEqual(30);
    }
  });
});
