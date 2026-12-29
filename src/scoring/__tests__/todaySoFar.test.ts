/**
 * A day is not failed before it happens: today is scored on what has come due.
 */
import { EVERY_DAY } from '../../data/models';
import {
  createTestDataLayer,
  type TestDataLayer,
} from '../../data/testing/createTestDataLayer';
import { addLocalDays, localMinuteOfDay } from '../../data/time/localDay';
import { msUntilNextQuarterHour } from '../FocusScoreSync';
import { createFocusScoreRefresher } from '../focusScoreRefresher';
import { recomputeFocusScore } from '../recompute';

const TODAY = '2026-06-15';
const MINUTE = 60_000;
const instant = (day: string, clock: string) =>
  new Date(`${day}T${clock}:00Z`).getTime();

describe('scoring a day that is still going', () => {
  let harness: TestDataLayer;
  let ids: string[];

  const at = (clock: string) => harness.time.setNow(instant(TODAY, clock));
  const scoreNow = async () =>
    (await recomputeFocusScore(harness.data, TODAY))?.score ?? null;

  async function focus(day: string, clock: string, minutes: number) {
    const startedAtMs = instant(day, clock);
    const session = await harness.data.focusSessions.start({
      kind: 'soundwave',
      startedAtMs,
    });
    await harness.data.focusSessions.end(session.id, {
      endedAtMs: startedAtMs + minutes * MINUTE,
    });
  }

  /** Ten good days: blocks at 07–08, 10–11 and 21–22, 45 minutes of focus. */
  beforeEach(async () => {
    harness = await createTestDataLayer({
      at: instant(addLocalDays(TODAY, -20), '09:00'),
      timeZone: 'UTC',
    });
    ids = [];
    for (const hour of [7, 10, 21]) {
      const block = await harness.data.routine.saveBlock({
        label: `At ${hour}`,
        kind: 'focus',
        startMinute: hour * 60,
        endMinute: (hour + 1) * 60,
        daysOfWeek: EVERY_DAY,
      });
      ids.push(block.id);
    }
    for (let ago = 10; ago >= 1; ago -= 1) {
      const day = addLocalDays(TODAY, -ago);
      harness.time.setNow(instant(day, '23:00'));
      for (const id of ids) {
        await harness.data.routine.setCompletion(id, 'done');
      }
      await focus(day, '15:00', 45);
    }
  });

  afterEach(() => harness.dispose());

  it('has no score before anything has come due, rather than a zero', async () => {
    at('07:00');
    expect(await scoreNow()).toBeNull();
    // So yesterday's stays the latest, and Home labels it as yesterday's.
    await createFocusScoreRefresher(harness.data).run('launch');
    expect(await harness.data.focusScores.getLatest()).toMatchObject({
      localDate: addLocalDays(TODAY, -1),
      score: 100,
    });
  });

  it('counts a block from the minute it ends', async () => {
    at('07:59');
    expect(await scoreNow()).toBeNull();
    at('08:00');
    // Missed, so it does count against the day.
    expect(await scoreNow()).toBeLessThan(50);
  });

  it('counts a block early once the user has marked it', async () => {
    at('07:10');
    await harness.data.routine.setCompletion(ids[0], 'done');
    expect(await scoreNow()).toBeGreaterThan(50);
    await harness.data.routine.setCompletion(ids[0], 'skipped');
    expect(await scoreNow()).toBeLessThan(50);
  });

  it('never dips for someone keeping to their day', async () => {
    const seen: (number | null)[] = [];
    at('08:00');
    await harness.data.routine.setCompletion(ids[0], 'done');
    seen.push(await scoreNow());
    at('11:00');
    await harness.data.routine.setCompletion(ids[1], 'done');
    seen.push(await scoreNow());
    await focus(TODAY, '15:00', 45);
    at('16:00');
    seen.push(await scoreNow());
    at('20:00');
    seen.push(await scoreNow());
    at('22:00');
    await harness.data.routine.setCompletion(ids[2], 'done');
    seen.push(await scoreNow());
    expect(seen).toEqual([81, 81, 100, 100, 100]);
  });

  it('counts everything once the day is over', async () => {
    at('08:00');
    await harness.data.routine.setCompletion(ids[0], 'done');
    expect(await scoreNow()).toBe(81);

    // Nothing more was done. One block of three, and no focus time.
    harness.time.setNow(instant(addLocalDays(TODAY, 1), '00:01'));
    const final = await recomputeFocusScore(harness.data, TODAY);
    expect(final?.score).toBe(21);
    expect(
      final?.contributions.find(part => part.id === 'focusTime'),
    ).toMatchObject({ state: 'present', subScore: 0 });
  });

  it('reads the clock in the local zone, not UTC', async () => {
    // 22:30 the evening before in UTC is 08:30 today in Sydney.
    harness.time.setTimeZone('Australia/Sydney');
    harness.time.setNow(instant(addLocalDays(TODAY, -1), '22:30'));
    expect(harness.data.today()).toBe(TODAY);
    expect(
      (await recomputeFocusScore(harness.data, TODAY))?.contributions.find(
        part => part.id === 'routineAdherence',
      ),
    ).toMatchObject({ state: 'present', comparedTo: 1 });
  });
});

describe('the clock helpers', () => {
  it('gives the wall-clock minute on both sides of a DST change', () => {
    const zone = 'Europe/London';
    // 29 March 2026: 01:00 GMT becomes 02:00 BST.
    expect(localMinuteOfDay(Date.parse('2026-03-29T00:59:00Z'), zone)).toBe(59);
    expect(localMinuteOfDay(Date.parse('2026-03-29T01:00:00Z'), zone)).toBe(
      120,
    );
    expect(
      localMinuteOfDay(Date.parse('2026-06-15T00:00:00Z'), 'Asia/Kathmandu'),
    ).toBe(345);
  });

  it('waits until the next quarter hour, and never spins', () => {
    const base = Date.parse('2026-06-15T08:00:00Z');
    expect(msUntilNextQuarterHour(base + 5 * MINUTE)).toBe(10 * MINUTE);
    expect(msUntilNextQuarterHour(base)).toBe(15 * MINUTE);
    expect(msUntilNextQuarterHour(base - 1)).toBe(1_000);
  });
});
