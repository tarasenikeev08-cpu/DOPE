/**
 * The SQL behind the review, against real SQLite.
 *
 * Covers the threshold inputs, the overlap join, the aftereffect window, and
 * the warm-up exclusion — the last being the one that would silently
 * manufacture a difference if it broke.
 */
import {
  createTestDataLayer,
  type TestDataLayer,
} from '../../../data/testing/createTestDataLayer';
import { addLocalDays, type LocalDate } from '../../../data/time/localDay';

const TODAY = '2026-12-12';
const day = (offset: number): LocalDate => addLocalDays(TODAY, offset);
const WINDOW_FROM = day(-89);

describe('activity analysis queries', () => {
  let harness: TestDataLayer;

  /** A settled score — the engine reporting at full strength. */
  const settled = (localDate: LocalDate, score: number) =>
    harness.data.focusScores.save({
      localDate,
      score,
      breakdown: { warmUpFactor: 1, confidence: 1, daysOfData: 14 },
    });

  /** A warm-up score, deliberately pulled toward 50 by the engine. */
  const warming = (localDate: LocalDate, score: number) =>
    harness.data.focusScores.save({
      localDate,
      score,
      breakdown: { warmUpFactor: 0.43, confidence: 0.43, daysOfData: 3 },
    });

  async function adoptAndKeep(
    activityId: string,
    tier: 'two_minute' | 'one_day',
    days: number[],
  ) {
    const adoption = await harness.data.activities.adopt({
      activityId,
      tier,
      startedOn: day(Math.min(...days, 0)),
    });
    for (const offset of days) {
      await harness.data.activities.logDay(adoption.id, 'kept', {
        localDate: day(offset),
      });
    }
    return adoption;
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

  describe('score splits', () => {
    it('averages kept days against the other scored days, in SQL', async () => {
      for (const offset of [-5, -4, -3, -2, -1, 0]) {
        await settled(day(offset), offset >= -2 ? 80 : 60);
      }
      // Kept on the three high-scoring days.
      await adoptAndKeep('water_on_waking', 'two_minute', [-2, -1, 0]);

      const [split] = await harness.data.activityAnalysis.getScoreSplits(
        WINDOW_FROM,
        TODAY,
      );

      expect(split.activityId).toBe('water_on_waking');
      expect(split.withDays).toBe(3);
      expect(split.withAverage).toBe(80);
      expect(split.withoutDays).toBe(3);
      expect(split.withoutAverage).toBe(60);
      expect(split.firstKeptOn).toBe(day(-2));
      expect(split.lastKeptOn).toBe(TODAY);
    });

    it('counts a missed day as a day WITHOUT, not as a kept one', async () => {
      await settled(day(-1), 90);
      await settled(TODAY, 40);

      const adoption = await harness.data.activities.adopt({
        activityId: 'twenty_breaths',
        tier: 'two_minute',
        startedOn: day(-1),
      });
      await harness.data.activities.logDay(adoption.id, 'kept', {
        localDate: day(-1),
      });
      await harness.data.activities.logDay(adoption.id, 'missed', {
        localDate: TODAY,
      });

      const [split] = await harness.data.activityAnalysis.getScoreSplits(
        WINDOW_FROM,
        TODAY,
      );
      expect(split.withDays).toBe(1);
      expect(split.withAverage).toBe(90);
      expect(split.withoutDays).toBe(1);
      expect(split.withoutAverage).toBe(40);
    });

    it('leaves out days whose score was still settling', async () => {
      // Warm-up scores rise with time regardless of behaviour, so including
      // them would invent a difference out of the formula.
      await warming(day(-3), 55);
      await warming(day(-2), 57);
      await settled(day(-1), 70);
      await settled(TODAY, 90);

      await adoptAndKeep('water_on_waking', 'two_minute', [-3, -2, 0]);

      const [split] = await harness.data.activityAnalysis.getScoreSplits(
        WINDOW_FROM,
        TODAY,
      );
      // Only TODAY counts on the kept side; the two warm-up days vanish.
      expect(split.withDays).toBe(1);
      expect(split.withAverage).toBe(90);
      expect(split.withoutDays).toBe(1);
      expect(split.withoutAverage).toBe(70);
    });

    it('treats a score with no warm-up factor recorded as settled', async () => {
      await harness.data.focusScores.save({ localDate: TODAY, score: 75 });
      await adoptAndKeep('water_on_waking', 'two_minute', [0]);

      const [split] = await harness.data.activityAnalysis.getScoreSplits(
        WINDOW_FROM,
        TODAY,
      );
      expect(split.withDays).toBe(1);
      expect(split.withAverage).toBe(75);
    });

    it('reports a day with no score at all as neither side', async () => {
      await settled(TODAY, 70);
      // Kept on a day the engine never scored.
      await adoptAndKeep('water_on_waking', 'two_minute', [-1, 0]);

      const [split] = await harness.data.activityAnalysis.getScoreSplits(
        WINDOW_FROM,
        TODAY,
      );
      expect(split.withDays).toBe(1);
      expect(split.withoutDays).toBe(0);
    });

    it('returns nothing when no activity was ever logged', async () => {
      await settled(TODAY, 70);
      expect(
        await harness.data.activityAnalysis.getScoreSplits(WINDOW_FROM, TODAY),
      ).toEqual([]);
    });

    it('stays inside the requested range', async () => {
      await settled(day(-200), 10);
      await settled(TODAY, 90);
      await adoptAndKeep('water_on_waking', 'two_minute', [-200, 0]);

      const [split] = await harness.data.activityAnalysis.getScoreSplits(
        WINDOW_FROM,
        TODAY,
      );
      expect(split.withDays).toBe(1);
      expect(split.withAverage).toBe(90);
    });
  });

  describe('overlap', () => {
    it('reports two practices kept on the same days, both ways round', async () => {
      for (const offset of [-2, -1, 0]) {
        await settled(day(offset), 70);
      }
      await adoptAndKeep('water_on_waking', 'two_minute', [-2, -1, 0]);
      await adoptAndKeep('twenty_breaths', 'two_minute', [-1, 0]);

      const overlaps = await harness.data.activityAnalysis.getOverlaps(
        WINDOW_FROM,
        TODAY,
      );

      expect(overlaps).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            activityId: 'water_on_waking',
            otherActivityId: 'twenty_breaths',
            sharedDays: 2,
          }),
          expect.objectContaining({
            activityId: 'twenty_breaths',
            otherActivityId: 'water_on_waking',
            sharedDays: 2,
          }),
        ]),
      );
    });

    it('reports none when practices never share a day', async () => {
      await settled(day(-1), 70);
      await settled(TODAY, 70);
      await adoptAndKeep('water_on_waking', 'two_minute', [-1]);
      await adoptAndKeep('twenty_breaths', 'two_minute', [0]);

      expect(
        await harness.data.activityAnalysis.getOverlaps(WINDOW_FROM, TODAY),
      ).toEqual([]);
    });

    it('never pairs a practice with itself', async () => {
      await settled(TODAY, 70);
      await adoptAndKeep('water_on_waking', 'two_minute', [0]);

      const overlaps = await harness.data.activityAnalysis.getOverlaps(
        WINDOW_FROM,
        TODAY,
      );
      expect(overlaps).toEqual([]);
    });
  });

  describe('aftereffect of a multi-day run', () => {
    async function seedRun() {
      const adoption = await harness.data.activities.adopt({
        activityId: 'three_days_water_only',
        tier: 'multi_day',
        startedOn: day(-9),
        endsOn: day(-7),
      });
      for (const offset of [-9, -8, -7]) {
        await settled(day(offset), 60);
        await harness.data.activities.logDay(adoption.id, 'kept', {
          localDate: day(offset),
        });
      }
      // The week after.
      for (const offset of [-6, -5, -4, -3, -2, -1, 0]) {
        await settled(day(offset), 80);
      }
      return adoption;
    }

    it('averages the run and the days after it separately', async () => {
      const adoption = await seedRun();

      const window =
        await harness.data.activityAnalysis.getAdoptionWindowScores(
          adoption.id,
          { afterDays: 7 },
        );

      expect(window).toEqual({
        adoptionId: adoption.id,
        duringDays: 3,
        duringAverage: 60,
        afterDays: 7,
        afterAverage: 80,
      });
    });

    it('stops the after-window at the requested number of days', async () => {
      const adoption = await seedRun();

      const window =
        await harness.data.activityAnalysis.getAdoptionWindowScores(
          adoption.id,
          { afterDays: 3 },
        );
      expect(window?.afterDays).toBe(3);
    });

    it('has nothing to report for a practice with no span', async () => {
      const adoption = await harness.data.activities.adopt({
        activityId: 'fifty_push_ups',
        tier: 'one_day',
      });

      expect(
        await harness.data.activityAnalysis.getAdoptionWindowScores(
          adoption.id,
        ),
      ).toBeNull();
    });

    it('returns null for an adoption that does not exist', async () => {
      expect(
        await harness.data.activityAnalysis.getAdoptionWindowScores('nope'),
      ).toBeNull();
    });

    it('reports zero days rather than failing when nothing was scored', async () => {
      const adoption = await harness.data.activities.adopt({
        activityId: 'five_days_walking',
        tier: 'multi_day',
        startedOn: day(-9),
        endsOn: day(-5),
      });

      expect(
        await harness.data.activityAnalysis.getAdoptionWindowScores(
          adoption.id,
        ),
      ).toEqual({
        adoptionId: adoption.id,
        duringDays: 0,
        duringAverage: null,
        afterDays: 0,
        afterAverage: null,
      });
    });

    it('rejects a nonsense after-window', async () => {
      const adoption = await harness.data.activities.adopt({
        activityId: 'five_days_walking',
        tier: 'multi_day',
        startedOn: day(-9),
        endsOn: day(-5),
      });

      await expect(
        harness.data.activityAnalysis.getAdoptionWindowScores(adoption.id, {
          afterDays: 0,
        }),
      ).rejects.toThrow(RangeError);
    });
  });

  describe('settled day count', () => {
    it('counts only settled scores in the range', async () => {
      await settled(day(-2), 70);
      await warming(day(-1), 55);
      await settled(TODAY, 80);

      expect(
        await harness.data.activityAnalysis.countSettledScoredDays(
          WINDOW_FROM,
          TODAY,
        ),
      ).toBe(2);
    });
  });
});
