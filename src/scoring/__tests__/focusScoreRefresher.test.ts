/**
 * The refresher: scopes, serialisation and the midnight delay.
 */
import { NativeModules } from 'react-native';
import {
  CATCH_UP_MAX_DAYS,
  catchUpRange,
  createFocusScoreRefresher,
} from '../focusScoreRefresher';
import { msUntilNextLocalDay } from '../FocusScoreSync';
import {
  createTestDataLayer,
  type TestDataLayer,
} from '../../data/testing/createTestDataLayer';
import { addLocalDays } from '../../data/time/localDay';

const TODAY = '2026-06-15';
const back = (days: number) => addLocalDays(TODAY, -days);

describe('catchUpRange', () => {
  let harness: TestDataLayer;

  beforeEach(async () => {
    harness = await createTestDataLayer({
      at: `${TODAY}T12:00:00Z`,
      timeZone: 'UTC',
    });
  });

  afterEach(async () => {
    await harness.dispose();
  });

  it('covers the full cap on a first launch, with nothing stored', async () => {
    expect(await catchUpRange(harness.data)).toEqual({
      from: back(CATCH_UP_MAX_DAYS - 1),
      to: TODAY,
    });
  });

  it('always re-does yesterday, even when today is already scored', async () => {
    // Today's score may have been written at lunchtime, before the day ended.
    await harness.data.focusScores.save({ localDate: TODAY, score: 60 });

    expect(await catchUpRange(harness.data)).toEqual({
      from: back(1),
      to: TODAY,
    });
  });

  it('reaches back to the last score after a gap, if its day was unfinished', async () => {
    harness.time.setNow(`${back(5)}T12:00:00Z`);
    await harness.data.focusScores.save({ localDate: back(5), score: 60 });
    harness.time.setNow(`${TODAY}T12:00:00Z`);

    expect(await catchUpRange(harness.data)).toEqual({
      from: back(5),
      to: TODAY,
    });
  });

  it('starts after the last score when that day was already finished', async () => {
    // Computed days later, so nothing about that day is still to come. Scoring
    // it again could only judge it by a routine it never had.
    await harness.data.focusScores.save({ localDate: back(5), score: 60 });

    expect(await catchUpRange(harness.data)).toEqual({
      from: back(4),
      to: TODAY,
    });
  });

  it('never reaches further back than the cap', async () => {
    await harness.data.focusScores.save({ localDate: back(300), score: 60 });

    expect(await catchUpRange(harness.data)).toEqual({
      from: back(CATCH_UP_MAX_DAYS - 1),
      to: TODAY,
    });
  });
});

describe('createFocusScoreRefresher', () => {
  let harness: TestDataLayer;

  beforeEach(async () => {
    harness = await createTestDataLayer({
      at: `${TODAY}T12:00:00Z`,
      timeZone: 'UTC',
    });
  });

  afterEach(async () => {
    await harness.dispose();
  });

  it('stores a score and reports the change', async () => {
    await harness.data.journal.upsert({ focusRating: 4, urgeIntensity: 1 });
    const refresher = createFocusScoreRefresher(harness.data);

    expect(refresher.getState().changeCount).toBe(0);
    await refresher.run('launch');

    expect(refresher.getState().changeCount).toBe(1);
    expect(refresher.getState().lastError).toBeNull();
    expect(await harness.data.focusScores.getByDate(TODAY)).not.toBeNull();
  });

  it('recomputes only today for an input change', async () => {
    await harness.data.journal.upsert({ focusRating: 4 });
    const refresher = createFocusScoreRefresher(harness.data);

    const outcome = await refresher.run('input');
    expect(outcome?.scored.map(result => result.localDate)).toEqual([TODAY]);
    expect(outcome?.cleared).toEqual([]);
  });

  it('serialises concurrent requests into one follow-up run', async () => {
    await harness.data.journal.upsert({ focusRating: 4 });
    const refresher = createFocusScoreRefresher(harness.data);

    // Ten taps in a row must not mean ten passes over SQLite.
    await Promise.all([
      refresher.run('input'),
      refresher.run('input'),
      refresher.run('input'),
      refresher.run('input'),
      refresher.run('input'),
    ]);

    // One run, plus at most one coalesced follow-up.
    expect(refresher.getState().changeCount).toBeLessThanOrEqual(2);
    expect(refresher.getState().isRunning).toBe(false);
  });

  it('upgrades a queued today-scope request to a catch-up', async () => {
    await harness.data.journal.upsert({
      localDate: back(3),
      focusRating: 4,
    });
    const refresher = createFocusScoreRefresher(harness.data);

    const first = refresher.run('input');
    refresher.request('input');
    refresher.request('foreground');
    await first;

    // The wider scope wins, so the older day gets scored too.
    expect(await harness.data.focusScores.getByDate(back(3))).not.toBeNull();
  });

  it('survives a failing engine without throwing', async () => {
    const broken = {
      ...harness.data,
      focusScores: {
        ...harness.data.focusScores,
        getLatest: () => Promise.reject(new Error('database is locked')),
      },
    };
    const refresher = createFocusScoreRefresher(broken);

    await expect(refresher.run('launch')).resolves.toBeNull();
    expect(refresher.getState().lastError?.message).toBe('database is locked');
    expect(refresher.getState().isRunning).toBe(false);
  });

  it('notifies subscribers', async () => {
    await harness.data.journal.upsert({ focusRating: 4 });
    const refresher = createFocusScoreRefresher(harness.data);
    const listener = jest.fn();
    const unsubscribe = refresher.subscribe(listener);

    await refresher.run('launch');
    expect(listener).toHaveBeenCalled();

    unsubscribe();
    const callsBefore = listener.mock.calls.length;
    await refresher.run('launch');
    expect(listener.mock.calls).toHaveLength(callsBefore);
  });
});

describe('the widget snapshot', () => {
  let harness: TestDataLayer;
  let written: string[];

  beforeEach(async () => {
    harness = await createTestDataLayer({
      at: `${TODAY}T12:00:00Z`,
      timeZone: 'UTC',
    });
    written = [];
    (NativeModules as Record<string, unknown>).WidgetSnapshotBridge = {
      write: (json: string) => {
        written.push(json);
        return Promise.resolve(true);
      },
      clear: () => Promise.resolve(true),
    };
  });

  afterEach(async () => {
    delete (NativeModules as Record<string, unknown>).WidgetSnapshotBridge;
    await harness.dispose();
  });

  it('is published on every refresh, whatever the trigger', async () => {
    await harness.data.journal.upsert({ focusRating: 4 });
    const refresher = createFocusScoreRefresher(harness.data);

    for (const reason of [
      'launch',
      'foreground',
      'rollover',
      'input',
    ] as const) {
      await refresher.run(reason);
    }

    expect(written).toHaveLength(4);
    expect(JSON.parse(written[0]).score).not.toBeNull();
  });

  it('is published even when the recompute changed nothing', async () => {
    // The nudge and the routine count move independently of the score, so the
    // widget cannot be left behind just because no score was rewritten.
    const refresher = createFocusScoreRefresher(harness.data);

    const outcome = await refresher.run('launch');
    expect(outcome?.scored).toEqual([]);
    expect(written).toHaveLength(1);
    expect(JSON.parse(written[0]).score).toBeNull();
  });

  it('does not fail a refresh when the widget write fails', async () => {
    (NativeModules as Record<string, unknown>).WidgetSnapshotBridge = {
      write: () => Promise.reject(new Error('no app group')),
      clear: () => Promise.resolve(true),
    };
    await harness.data.journal.upsert({ focusRating: 4 });
    const refresher = createFocusScoreRefresher(harness.data);

    await refresher.run('launch');

    expect(refresher.getState().lastError).toBeNull();
    expect(await harness.data.focusScores.getByDate(TODAY)).not.toBeNull();
  });
});

describe('a finished day keeps its score', () => {
  let harness: TestDataLayer;

  beforeEach(async () => {
    harness = await createTestDataLayer({
      at: `${back(1)}T09:00:00Z`,
      timeZone: 'UTC',
    });
  });

  afterEach(() => harness.dispose());

  /** Yesterday with one block done out of one, scored the next morning. */
  async function scoredYesterday() {
    const { data, time } = harness;
    const block = await data.routine.saveBlock({
      kind: 'custom',
      label: 'Read',
      startMinute: 540,
      endMinute: 600,
    });
    await data.routine.setCompletion(block.id, 'done');
    time.setNow(`${TODAY}T08:00:00Z`);
    const refresher = createFocusScoreRefresher(data);
    refresher.request('launch');
    await refresher.whenIdle();
    const before = await data.focusScores.getByDate(back(1));
    expect(before).not.toBeNull();
    return { refresher, before: before! };
  }

  it('when the routine is edited afterwards', async () => {
    // "Editing the routine config must not retroactively rewrite past days."
    const { refresher, before } = await scoredYesterday();
    await harness.data.routine.saveBlock({
      kind: 'custom',
      label: 'Walk',
      startMinute: 700,
      endMinute: 730,
    });
    harness.time.setNow(`${TODAY}T09:00:00Z`);
    refresher.request('foreground');
    await refresher.whenIdle();

    expect(await harness.data.focusScores.getByDate(back(1))).toEqual(before);
  });

  it('unless something about that day itself changed', async () => {
    const { refresher, before } = await scoredYesterday();
    harness.time.setNow(`${TODAY}T09:00:00Z`);
    await harness.data.journal.upsert({ localDate: back(1), focusRating: 1 });
    refresher.request('foreground');
    await refresher.whenIdle();

    const after = await harness.data.focusScores.getByDate(back(1));
    expect(after?.score).not.toBe(before.score);
  });
});

describe('msUntilNextLocalDay', () => {
  it('counts to the next local midnight, not a fixed 24 hours', () => {
    const nowMs = Date.parse('2026-06-15T22:30:00Z');
    expect(msUntilNextLocalDay(nowMs, 'UTC')).toBe(90 * 60_000);
  });

  it('uses the local zone, not UTC', () => {
    // 22:30 UTC is 07:30 the next day in Tokyo, so midnight is 16.5h away.
    const nowMs = Date.parse('2026-06-15T22:30:00Z');
    expect(msUntilNextLocalDay(nowMs, 'Asia/Tokyo')).toBe(16.5 * 3_600_000);
  });

  it('handles a 23-hour spring-forward day', () => {
    // New York loses an hour at 02:00 on 2026-03-08, so the local day that
    // starts then is 23 hours long.
    const nowMs = Date.parse('2026-03-08T05:00:00Z'); // 00:00 EST
    expect(msUntilNextLocalDay(nowMs, 'America/New_York')).toBe(23 * 3_600_000);
  });

  it('handles a 25-hour fall-back day', () => {
    const nowMs = Date.parse('2026-11-01T04:00:00Z'); // 00:00 EDT
    expect(msUntilNextLocalDay(nowMs, 'America/New_York')).toBe(25 * 3_600_000);
  });

  it('never returns zero or a negative delay', () => {
    const atMidnight = Date.parse('2026-06-15T00:00:00Z');
    expect(msUntilNextLocalDay(atMidnight, 'UTC')).toBeGreaterThan(0);
  });
});
