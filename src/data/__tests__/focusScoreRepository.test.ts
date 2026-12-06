import {
  createTestDataLayer,
  type TestDataLayer,
} from '../testing/createTestDataLayer';

describe('FocusScoreRepository', () => {
  let harness: TestDataLayer;

  beforeEach(async () => {
    harness = await createTestDataLayer({
      at: '2026-06-15T12:00:00Z',
      timeZone: 'America/New_York',
    });
  });

  afterEach(async () => {
    await harness.dispose();
  });

  describe('write path', () => {
    it('stores a score with its input breakdown', async () => {
      const record = await harness.data.focusScores.save({
        score: 72,
        breakdown: {
          blockedAttempts: 4,
          routineAdherence: 0.75,
          journalFocusRating: 3,
          journalUrgeIntensity: 2,
          focusMinutes: 50,
          components: { consistency: 12.5 },
        },
      });

      expect(record.localDate).toBe('2026-06-15');
      expect(record.score).toBe(72);
      expect(record.computedAtMs).toBe(Date.parse('2026-06-15T12:00:00Z'));
      // The breakdown round-trips through JSON intact, floats included.
      expect(record.breakdown).toEqual({
        blockedAttempts: 4,
        routineAdherence: 0.75,
        journalFocusRating: 3,
        journalUrgeIntensity: 2,
        focusMinutes: 50,
        components: { consistency: 12.5 },
      });
    });

    it('defaults the breakdown to an empty object', async () => {
      const record = await harness.data.focusScores.save({ score: 50 });
      expect(record.breakdown).toEqual({});
    });

    it('replaces the score for a day rather than adding a row', async () => {
      await harness.data.focusScores.save({ score: 40 });
      harness.time.advanceMs(60_000);
      const recomputed = await harness.data.focusScores.save({
        score: 85,
        breakdown: { focusMinutes: 120 },
      });

      expect(recomputed.score).toBe(85);
      expect(recomputed.breakdown).toEqual({ focusMinutes: 120 });
      expect(recomputed.computedAtMs).toBe(Date.parse('2026-06-15T12:01:00Z'));
      expect(
        await harness.data.focusScores.getSeries('2026-06-01', '2026-06-30'),
      ).toHaveLength(1);
    });

    it('accepts the score boundaries', async () => {
      expect((await harness.data.focusScores.save({ score: 0 })).score).toBe(0);
      expect((await harness.data.focusScores.save({ score: 100 })).score).toBe(
        100,
      );
    });

    it('rejects out-of-range or non-integer scores', async () => {
      for (const score of [-1, 101, 72.5, NaN]) {
        await expect(
          harness.data.focusScores.save({ score, localDate: '2026-06-01' }),
        ).rejects.toThrow(RangeError);
      }
    });
  });

  describe('time series reads', () => {
    beforeEach(async () => {
      const scores: [string, number][] = [
        ['2026-06-10', 40],
        ['2026-06-11', 50],
        ['2026-06-12', 60],
        ['2026-06-15', 90],
      ];
      for (const [localDate, score] of scores) {
        await harness.data.focusScores.save({ localDate, score });
      }
    });

    it('returns the series ascending for charting', async () => {
      const series = await harness.data.focusScores.getSeries(
        '2026-06-10',
        '2026-06-12',
      );
      expect(series.map(s => [s.localDate, s.score])).toEqual([
        ['2026-06-10', 40],
        ['2026-06-11', 50],
        ['2026-06-12', 60],
      ]);
    });

    it('leaves gaps for days with no score', async () => {
      const series = await harness.data.focusScores.getSeries(
        '2026-06-12',
        '2026-06-15',
      );
      expect(series.map(s => s.localDate)).toEqual([
        '2026-06-12',
        '2026-06-15',
      ]);
    });

    it('returns null and an empty series outside the data', async () => {
      expect(await harness.data.focusScores.getByDate('2026-06-13')).toBeNull();
      expect(
        await harness.data.focusScores.getSeries('2026-07-01', '2026-07-31'),
      ).toEqual([]);
    });

    it('reads today and the latest score', async () => {
      expect((await harness.data.focusScores.getToday())?.score).toBe(90);
      expect((await harness.data.focusScores.getLatest())?.localDate).toBe(
        '2026-06-15',
      );
    });

    it('averages a range, returning null when it holds no scores', async () => {
      expect(
        await harness.data.focusScores.averageInRange(
          '2026-06-10',
          '2026-06-12',
        ),
      ).toBe(50);
      expect(
        await harness.data.focusScores.averageInRange(
          '2026-07-01',
          '2026-07-31',
        ),
      ).toBeNull();
    });

    it('deletes a day', async () => {
      expect(await harness.data.focusScores.delete('2026-06-10')).toBe(true);
      expect(await harness.data.focusScores.delete('2026-06-10')).toBe(false);
      expect(await harness.data.focusScores.getByDate('2026-06-10')).toBeNull();
    });
  });

  describe('resilience', () => {
    it('falls back to an empty breakdown if the stored JSON is corrupt', async () => {
      await harness.data.focusScores.save({ score: 60 });
      // Simulate corruption from an older build or a partial write.
      await harness.driver.execute(
        'UPDATE focus_scores SET breakdown = ? WHERE local_date = ?',
        ['{not json', '2026-06-15'],
      );

      const record = await harness.data.focusScores.getByDate('2026-06-15');
      expect(record?.score).toBe(60);
      expect(record?.breakdown).toEqual({});
    });
  });

  describe('timezone handling', () => {
    it('keys the score to the local day', async () => {
      // 23:30 local on the 15th, already the 16th in UTC.
      harness.time.setNow('2026-06-16T03:30:00Z');
      const record = await harness.data.focusScores.save({ score: 55 });
      expect(record.localDate).toBe('2026-06-15');
    });
  });
});
