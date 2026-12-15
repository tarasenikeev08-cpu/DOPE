/**
 * End-to-end: repositories -> collectInputs -> scoreDay -> focusScoreRepository.
 *
 * The formula itself is covered by focusScore.test.ts. What is proved here is
 * that the engine reads the right rows, honours the step-2 local-day logic,
 * stores a breakdown that explains the number, and does not invent scores for
 * days the user was absent.
 */
import {
  createTestDataLayer,
  type TestDataLayer,
} from '../../data/testing/createTestDataLayer';
import { EVERY_DAY } from '../../data/models';
import { addLocalDays, type LocalDate } from '../../data/time/localDay';
import { FOCUS_SCORE_VERSION, WARM_UP_DAYS } from '../focusScore';
import {
  recomputeFocusScore,
  recomputeFocusScores,
  recomputeRecentFocusScores,
} from '../recompute';

const MINUTE = 60_000;
const TODAY = '2026-06-15';
const back = (days: number): LocalDate => addLocalDays(TODAY, -days);

describe('the Focus Score engine against real SQLite', () => {
  let harness: TestDataLayer;

  /** A routine of `count` blocks, every day, created `createdDaysAgo` ago. */
  async function seedRoutine(count: number, createdDaysAgo = 60) {
    const createdAtMs = new Date(`${back(createdDaysAgo)}T09:00:00Z`).getTime();
    harness.time.setNow(createdAtMs);

    const ids: string[] = [];
    for (let index = 0; index < count; index += 1) {
      const block = await harness.data.routine.saveBlock({
        label: `Block ${index + 1}`,
        kind: 'focus',
        startMinute: 8 * 60 + index * 60,
        endMinute: 9 * 60 + index * 60,
        daysOfWeek: EVERY_DAY,
      });
      ids.push(block.id);
    }

    harness.time.setNow(`${TODAY}T12:00:00Z`);
    return ids;
  }

  /** Logs a completed focus session of `minutes` on a given local day. */
  async function seedFocus(localDate: LocalDate, minutes: number) {
    const startedAtMs = new Date(`${localDate}T10:00:00Z`).getTime();
    const session = await harness.data.focusSessions.start({
      kind: 'soundwave',
      startedAtMs,
    });
    await harness.data.focusSessions.end(session.id, {
      endedAtMs: startedAtMs + minutes * MINUTE,
    });
  }

  beforeEach(async () => {
    harness = await createTestDataLayer({
      at: `${TODAY}T12:00:00Z`,
      timeZone: 'UTC',
    });
  });

  afterEach(async () => {
    await harness.dispose();
  });

  describe('storing the result', () => {
    it('saves the score and a breakdown that explains it', async () => {
      const ids = await seedRoutine(2);
      await harness.data.routine.setCompletion(ids[0], 'done');
      await seedFocus(TODAY, 30);
      await harness.data.journal.upsert({
        focusRating: 4,
        urgeIntensity: 1,
      });

      const result = await recomputeFocusScore(harness.data);
      expect(result).not.toBeNull();

      const stored = await harness.data.focusScores.getByDate(TODAY);
      expect(stored?.score).toBe(result!.score);
      expect(stored?.breakdown.version).toBe(FOCUS_SCORE_VERSION);
      expect(stored?.breakdown.rawValue).toBe(result!.rawValue);
      expect(stored?.breakdown.daysOfData).toBe(result!.daysOfData);

      // The per-component audit survives the JSON round-trip.
      const contributions = stored?.breakdown.contributions ?? [];
      expect(contributions.map(part => part.id)).toEqual([
        'routineAdherence',
        'focusTime',
        'journalFocus',
        'journalUrges',
        'blockedAttempts',
      ]);
      expect(
        contributions.find(part => part.id === 'blockedAttempts')?.state,
      ).toBe('unavailable');

      // And the legacy top-level fields stay populated for existing readers.
      expect(stored?.breakdown.routineAdherence).toBeCloseTo(0.5, 10);
      expect(stored?.breakdown.focusMinutes).toBe(30);
      expect(stored?.breakdown.journalFocusRating).toBe(4);
      expect(stored?.breakdown.journalUrgeIntensity).toBe(1);
    });

    it('is idempotent: recomputing the same day replaces, not duplicates', async () => {
      await seedFocus(TODAY, 20);
      await harness.data.journal.upsert({ focusRating: 4 });

      const first = await recomputeFocusScore(harness.data);
      const second = await recomputeFocusScore(harness.data);

      expect(second!.score).toBe(first!.score);
      const series = await harness.data.focusScores.getSeries(TODAY, TODAY);
      expect(series).toHaveLength(1);
    });

    it('picks up a changed input on the next recompute', async () => {
      const ids = await seedRoutine(2);
      await recomputeFocusScore(harness.data);
      const before = (await harness.data.focusScores.getByDate(TODAY))!.score;

      await harness.data.routine.setCompletion(ids[0], 'done');
      await harness.data.routine.setCompletion(ids[1], 'done');
      await recomputeFocusScore(harness.data);

      const after = (await harness.data.focusScores.getByDate(TODAY))!.score;
      expect(after).toBeGreaterThan(before);
    });
  });

  describe('days the user was absent', () => {
    it('stores nothing for a day with no routine and nothing recorded', async () => {
      const outcome = await recomputeFocusScores(harness.data, {
        from: TODAY,
        to: TODAY,
      });

      expect(outcome.scored).toEqual([]);
      expect(outcome.cleared).toEqual([TODAY]);
      expect(await harness.data.focusScores.getByDate(TODAY)).toBeNull();
    });

    it('clears a stale score when its only input is deleted', async () => {
      await harness.data.journal.upsert({ focusRating: 5 });
      await recomputeFocusScore(harness.data);
      expect(await harness.data.focusScores.getByDate(TODAY)).not.toBeNull();

      await harness.data.journal.delete(TODAY);
      await recomputeFocusScore(harness.data);

      expect(await harness.data.focusScores.getByDate(TODAY)).toBeNull();
    });

    it('leaves gaps in the series rather than filling them with low scores', async () => {
      // Check-ins on two days only. No routine, and two focus days would not
      // be a practice, so these are the only scorable days in the range.
      await harness.data.journal.upsert({
        localDate: back(4),
        focusRating: 4,
      });
      await harness.data.journal.upsert({
        localDate: back(2),
        focusRating: 4,
      });

      const outcome = await recomputeFocusScores(harness.data, {
        from: back(5),
        to: TODAY,
      });

      expect(outcome.scored.map(result => result.localDate)).toEqual([
        back(4),
        back(2),
      ]);
      expect(outcome.cleared).toEqual([back(5), back(3), back(1), TODAY]);
    });
  });

  describe('local-day handling', () => {
    it('attributes inputs to the local day, not the UTC day', async () => {
      // 23:30 local in Tokyo on the 15th is 14:30 UTC on the 15th; 00:30 local
      // on the 16th is 15:30 UTC on the 15th. Both must land on their own
      // LOCAL day.
      await harness.dispose();
      harness = await createTestDataLayer({
        at: `${TODAY}T12:00:00Z`,
        timeZone: 'Asia/Tokyo',
      });

      const lateOn15th = new Date('2026-06-15T13:30:00Z').getTime();
      const earlyOn16th = new Date('2026-06-15T16:30:00Z').getTime();

      const first = await harness.data.focusSessions.start({
        kind: 'soundwave',
        startedAtMs: lateOn15th,
      });
      await harness.data.focusSessions.end(first.id, {
        endedAtMs: lateOn15th + 30 * MINUTE,
      });
      const second = await harness.data.focusSessions.start({
        kind: 'soundwave',
        startedAtMs: earlyOn16th,
      });
      await harness.data.focusSessions.end(second.id, {
        endedAtMs: earlyOn16th + 60 * MINUTE,
      });

      // A check-in on each day, so both are scored and the focus minutes the
      // engine read for each can be inspected. Two session days are not a
      // practice, so focus time itself stays absent — but the minutes it
      // measured are still reported, which is what this test is about.
      await harness.data.journal.upsert({
        localDate: '2026-06-15',
        focusRating: 3,
      });
      await harness.data.journal.upsert({
        localDate: '2026-06-16',
        focusRating: 3,
      });

      harness.time.setNow('2026-06-16T12:00:00Z');
      const outcome = await recomputeFocusScores(harness.data, {
        from: '2026-06-15',
        to: '2026-06-16',
      });

      const minutesFor = (date: LocalDate) =>
        outcome.scored
          .find(result => result.localDate === date)!
          .contributions.find(part => part.id === 'focusTime')!.rawValue;

      expect(minutesFor('2026-06-15')).toBe(30);
      expect(minutesFor('2026-06-16')).toBe(60);
    });

    it('uses the data layer clock for "today"', async () => {
      await seedFocus(TODAY, 15);
      await harness.data.journal.upsert({ focusRating: 3 });
      const result = await recomputeFocusScore(harness.data);

      expect(result!.localDate).toBe(harness.data.today());
    });
  });

  describe('routine history', () => {
    it('does not judge days before the routine existed', async () => {
      // A block created today must not make last week look like a week of
      // missed commitments.
      await seedRoutine(3, 0);
      await harness.data.journal.upsert({
        localDate: back(5),
        focusRating: 4,
      });

      const outcome = await recomputeFocusScores(harness.data, {
        from: back(5),
        to: back(5),
      });

      const routine = outcome.scored[0].contributions.find(
        part => part.id === 'routineAdherence',
      )!;
      expect(routine.state).toBe('absent');
      expect(routine.note).toMatch(/no routine blocks scheduled/i);
    });

    it('counts a block from the day it was created onward', async () => {
      await seedRoutine(2, 3);

      const outcome = await recomputeFocusScores(harness.data, {
        from: back(4),
        to: back(3),
      });

      const stateOn = (date: LocalDate) =>
        outcome.scored
          .find(result => result.localDate === date)
          ?.contributions.find(part => part.id === 'routineAdherence')?.state;

      expect(stateOn(back(4))).toBeUndefined(); // not scored: nothing existed
      expect(stateOn(back(3))).toBe('present');
    });

    it('ignores a disabled block, so removing one does not rewrite history', async () => {
      const ids = await seedRoutine(2);
      await harness.data.routine.setCompletion(ids[0], 'done');
      const before = (await recomputeFocusScore(harness.data))!;
      expect(before.contributions[0].subScore).toBeCloseTo(0.5, 10);
      expect(before.contributions[0].rawValue).toBe(1);
      expect(before.contributions[0].comparedTo).toBe(2);

      // "Remove" is a soft delete, which is what keeps the completion row.
      const blocks = await harness.data.routine.listBlocks();
      const second = blocks.find(block => block.id === ids[1])!;
      await harness.data.routine.saveBlock({
        id: second.id,
        label: second.label,
        kind: second.kind,
        startMinute: second.startMinute,
        endMinute: second.endMinute,
        daysOfWeek: second.daysOfWeek,
        isEnabled: false,
      });

      const after = (await recomputeFocusScore(harness.data))!;
      // One scheduled block, one done: adherence is now 1, and the earlier
      // completion is still on record.
      expect(after.contributions[0].subScore).toBe(1);
      expect(after.contributions[0].comparedTo).toBe(1);
      expect(await harness.data.routine.getCompletions(TODAY)).toHaveLength(1);
    });
  });

  describe('establishing a soundwave practice', () => {
    it('needs three session days inside the window', async () => {
      await seedFocus(back(2), 20);
      await seedFocus(back(1), 20);
      await harness.data.journal.upsert({ focusRating: 3 });

      const two = (await recomputeFocusScore(harness.data))!;
      expect(
        two.contributions.find(part => part.id === 'focusTime')!.state,
      ).toBe('absent');

      await seedFocus(TODAY, 20);
      const three = (await recomputeFocusScore(harness.data))!;
      const focus = three.contributions.find(part => part.id === 'focusTime')!;
      expect(focus.state).toBe('present');
      expect(focus.comparedTo).toBe(20);
      expect(focus.subScore).toBe(1);
    });

    it('does not count sessions that fell out of the 14-day window', async () => {
      for (const day of [20, 19, 18]) {
        await seedFocus(back(day), 30);
      }
      await harness.data.journal.upsert({ focusRating: 3 });

      const result = (await recomputeFocusScore(harness.data))!;
      expect(
        result.contributions.find(part => part.id === 'focusTime')!.state,
      ).toBe('absent');
    });

    it('takes the median, so one long afternoon does not raise the bar', async () => {
      await seedFocus(back(2), 20);
      await seedFocus(back(1), 20);
      await seedFocus(TODAY, 240);
      await harness.data.journal.upsert({ focusRating: 3 });

      const result = (await recomputeFocusScore(harness.data))!;
      const focus = result.contributions.find(part => part.id === 'focusTime')!;

      // Median of 20/20/240 is 20, not the 93 the mean would give.
      expect(focus.comparedTo).toBe(20);
      expect(focus.rawValue).toBe(240);
      expect(focus.subScore).toBe(1);
    });

    it('measures a drop from the established practice', async () => {
      for (const day of [4, 3, 2, 1]) {
        await seedFocus(back(day), 40);
      }
      await seedFocus(TODAY, 10);
      await harness.data.journal.upsert({ focusRating: 3 });

      const result = (await recomputeFocusScore(harness.data))!;
      const focus = result.contributions.find(part => part.id === 'focusTime')!;

      expect(focus.comparedTo).toBe(40);
      expect(focus.rawValue).toBe(10);
      expect(focus.subScore).toBe(0.25);
    });
  });

  describe('warm-up over real history', () => {
    it('counts distinct days of recorded data, not calendar days', async () => {
      await seedFocus(back(6), 10);
      await seedFocus(back(4), 10);
      await seedFocus(TODAY, 10);

      const result = (await recomputeFocusScore(harness.data))!;
      expect(result.daysOfData).toBe(3);
      expect(result.warmUpFactor).toBeCloseTo(3 / 7, 3);
      expect(result.isWarmingUp).toBe(true);
    });

    it('does not count a configured routine as a day of data', async () => {
      // Setting up a routine and never returning is not a week of use.
      await seedRoutine(3);
      const result = (await recomputeFocusScore(harness.data))!;

      expect(result.daysOfData).toBe(0);
      expect(result.score).toBe(50);
    });

    it('reaches full strength after a week of real use', async () => {
      for (let day = WARM_UP_DAYS - 1; day >= 0; day -= 1) {
        await seedFocus(back(day), 60);
      }

      const result = (await recomputeFocusScore(harness.data))!;
      expect(result.daysOfData).toBe(WARM_UP_DAYS);
      expect(result.warmUpFactor).toBe(1);
      expect(result.isWarmingUp).toBe(false);
    });

    it('warms up again after a long absence', async () => {
      // Heavy use, then a gap wider than the 30-day window.
      for (let day = 70; day >= 60; day -= 1) {
        await seedFocus(back(day), 60);
      }
      await harness.data.journal.upsert({ focusRating: 4 });

      const result = (await recomputeFocusScore(harness.data))!;
      expect(result.daysOfData).toBe(1);
      expect(result.isWarmingUp).toBe(true);
    });
  });

  describe('realistic multi-day scenarios', () => {
    it('a consistent user climbs out of warm-up to a high score', async () => {
      const ids = await seedRoutine(3);

      for (let day = 13; day >= 0; day -= 1) {
        const date = back(day);
        for (const id of ids) {
          await harness.data.routine.setCompletion(id, 'done', {
            localDate: date,
          });
        }
        await seedFocus(date, 45);
        await harness.data.journal.upsert({
          localDate: date,
          focusRating: 4,
          urgeIntensity: 1,
        });
      }

      const outcome = await recomputeFocusScores(harness.data, {
        from: back(13),
        to: TODAY,
      });
      const scores = outcome.scored.map(result => result.score);

      expect(scores).toHaveLength(14);
      // Rises through warm-up, then settles: the inputs stop changing, so the
      // score must stop moving. Index 6 is the seventh day of data, which is
      // where warm-up completes, so everything from there on is identical.
      expect(scores[0]).toBeLessThan(scores[5]);
      expect(scores[5]).toBeLessThan(scores[6]);
      expect(scores.slice(6)).toEqual(Array(8).fill(scores[6]));
      expect(scores[6]).toBeGreaterThan(80);
      expect(outcome.scored[6].isProvisional).toBe(false);
    });

    it('a relapse week shows up as a fall, without hitting the floor', async () => {
      const ids = await seedRoutine(2);

      // Two good weeks.
      for (let day = 20; day >= 7; day -= 1) {
        const date = back(day);
        for (const id of ids) {
          await harness.data.routine.setCompletion(id, 'done', {
            localDate: date,
          });
        }
        await seedFocus(date, 60);
        await harness.data.journal.upsert({
          localDate: date,
          focusRating: 5,
          urgeIntensity: 1,
        });
      }
      // Then a week of nothing kept, still checking in honestly.
      for (let day = 6; day >= 0; day -= 1) {
        await harness.data.journal.upsert({
          localDate: back(day),
          focusRating: 2,
          urgeIntensity: 4,
        });
      }

      const outcome = await recomputeFocusScores(harness.data, {
        from: back(20),
        to: TODAY,
      });
      const scoreOn = (date: LocalDate) =>
        outcome.scored.find(result => result.localDate === date)!.score;

      expect(scoreOn(back(7))).toBeGreaterThan(90);
      expect(scoreOn(TODAY)).toBeLessThan(20);
      // The routine was scheduled and missed, so this is a genuine floor-ish
      // score — but the honest check-in is still counted, not ignored.
      expect(scoreOn(TODAY)).toBeGreaterThan(0);
    });

    it('a journal-only user gets a modest, hedged score rather than a wild one', async () => {
      const journalEveryDay = async (focusRating: number, urges: number) => {
        for (let day = 9; day >= 0; day -= 1) {
          await harness.data.journal.upsert({
            localDate: back(day),
            focusRating,
            urgeIntensity: urges,
          });
        }
        return (await recomputeFocusScore(harness.data))!;
      };

      // Best possible self-report on the 1–10 scale: focus at the ceiling,
      // urges at the floor, where 1 means none.
      const flawless = await journalEveryDay(10, 1);

      expect(flawless.warmUpFactor).toBe(1);
      // No routine and no soundwave practice, so the journal is all there is:
      // the raw value is a full 100, and breadth alone holds it back to 69.
      expect(flawless.rawValue).toBe(100);
      expect(flawless.isProvisional).toBe(true);
      expect(flawless.score).toBe(69);

      // Still sensitive. A poor-but-not-worst day: focus near the floor,
      // urges past the middle.
      //
      //   focus  (3 - 1) / 9           = 0.222
      //   urges  1 - (7 - 1) / 9       = 0.333
      //   raw    100 x (0.15 x 0.222 + 0.10 x 0.333) / 0.25  = 26.7
      //   breadth 0.25 / 0.65          = 0.385
      //   score  50 + (26.7 - 50) x 0.385                    = 41
      const struggling = await journalEveryDay(3, 7);
      expect(struggling.score).toBeLessThan(50);
      expect(struggling.score).toBe(41);
    });

    it('a partial day is scored on what is known, not on what is missing', async () => {
      const ids = await seedRoutine(4);
      for (let day = 9; day >= 0; day -= 1) {
        await seedFocus(back(day), 30);
      }
      // Today: routine half kept, no check-in.
      await harness.data.routine.setCompletion(ids[0], 'done');
      await harness.data.routine.setCompletion(ids[1], 'done');

      const result = (await recomputeFocusScore(harness.data))!;
      const states = Object.fromEntries(
        result.contributions.map(part => [part.id, part.state]),
      );

      expect(states).toEqual({
        routineAdherence: 'present',
        focusTime: 'present',
        journalFocus: 'absent',
        journalUrges: 'absent',
        blockedAttempts: 'unavailable',
      });
      expect(result.breadthFactor).toBe(1);
      expect(result.score).toBeGreaterThan(30);
      expect(result.score).toBeLessThan(70);
    });
  });

  describe('range handling', () => {
    it('recomputes the trailing week by default', async () => {
      await seedRoutine(1);
      const outcome = await recomputeRecentFocusScores(harness.data);
      const touched = [
        ...outcome.scored.map(r => r.localDate),
        ...outcome.cleared,
      ];

      expect(touched).toHaveLength(7);
      expect(touched).toContain(TODAY);
      expect(touched).toContain(back(6));
    });

    it('rejects a backwards range', async () => {
      await expect(
        recomputeFocusScores(harness.data, { from: TODAY, to: back(3) }),
      ).rejects.toThrow(RangeError);
    });

    it('rejects a non-positive day count', async () => {
      await expect(recomputeRecentFocusScores(harness.data, 0)).rejects.toThrow(
        RangeError,
      );
    });
  });
});
