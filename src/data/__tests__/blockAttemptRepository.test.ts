import {
  createTestDataLayer,
  type TestDataLayer,
} from '../testing/createTestDataLayer';

describe('BlockAttemptRepository', () => {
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

  describe('recording attempts', () => {
    it('creates the day row on first attempt', async () => {
      const day = await harness.data.blockAttempts.record();

      expect(day.localDate).toBe('2026-06-15');
      expect(day.attemptCount).toBe(1);
      expect(day.lastAttemptAtMs).toBe(Date.parse('2026-06-15T12:00:00Z'));
    });

    it('increments the tally rather than adding rows', async () => {
      await harness.data.blockAttempts.record();
      await harness.data.blockAttempts.record();
      const third = await harness.data.blockAttempts.record();

      expect(third.attemptCount).toBe(3);
      expect(
        await harness.data.blockAttempts.getRange('2026-06-01', '2026-06-30'),
      ).toHaveLength(1);
    });

    it('can add several attempts at once', async () => {
      const day = await harness.data.blockAttempts.record({ count: 5 });
      expect(day.attemptCount).toBe(5);

      const more = await harness.data.blockAttempts.record({ count: 3 });
      expect(more.attemptCount).toBe(8);
    });

    it('tracks the most recent attempt instant and never moves it backwards', async () => {
      harness.time.setNow('2026-06-15T14:00:00Z');
      await harness.data.blockAttempts.record();

      // A late-arriving report from earlier in the day must not rewind this.
      const day = await harness.data.blockAttempts.record({
        atMs: Date.parse('2026-06-15T09:00:00Z'),
      });

      expect(day.attemptCount).toBe(2);
      expect(day.lastAttemptAtMs).toBe(Date.parse('2026-06-15T14:00:00Z'));
    });

    it('keeps separate tallies per local day', async () => {
      await harness.data.blockAttempts.record({ localDate: '2026-06-14' });
      await harness.data.blockAttempts.record({ localDate: '2026-06-15' });
      await harness.data.blockAttempts.record({ localDate: '2026-06-15' });

      expect(
        (await harness.data.blockAttempts.getByDate('2026-06-14'))
          ?.attemptCount,
      ).toBe(1);
      expect(
        (await harness.data.blockAttempts.getByDate('2026-06-15'))
          ?.attemptCount,
      ).toBe(2);
    });

    it('rejects a non-positive or fractional count', async () => {
      for (const count of [0, -1, 1.5]) {
        await expect(
          harness.data.blockAttempts.record({ count }),
        ).rejects.toThrow(RangeError);
      }
    });

    it('rejects an invalid local date', async () => {
      await expect(
        harness.data.blockAttempts.record({ localDate: '2026-13-01' }),
      ).rejects.toThrow(RangeError);
    });
  });

  describe('setCount — reconciling with the native extension', () => {
    it('overwrites the tally instead of incrementing', async () => {
      await harness.data.blockAttempts.record({ count: 4 });
      const reconciled = await harness.data.blockAttempts.setCount(
        '2026-06-15',
        10,
      );
      expect(reconciled.attemptCount).toBe(10);
    });

    it('creates the row if the day has none', async () => {
      const day = await harness.data.blockAttempts.setCount('2026-06-01', 7);
      expect(day.attemptCount).toBe(7);
    });

    it('allows zero but rejects negatives', async () => {
      const zeroed = await harness.data.blockAttempts.setCount('2026-06-15', 0);
      expect(zeroed.attemptCount).toBe(0);
      await expect(
        harness.data.blockAttempts.setCount('2026-06-15', -1),
      ).rejects.toThrow(RangeError);
    });
  });

  describe('reads', () => {
    beforeEach(async () => {
      await harness.data.blockAttempts.setCount('2026-06-10', 2);
      await harness.data.blockAttempts.setCount('2026-06-12', 5);
      await harness.data.blockAttempts.setCount('2026-06-15', 1);
    });

    it('returns null for a day with no attempts', async () => {
      expect(
        await harness.data.blockAttempts.getByDate('2026-06-11'),
      ).toBeNull();
    });

    it('reads today', async () => {
      expect((await harness.data.blockAttempts.getToday())?.attemptCount).toBe(
        1,
      );
    });

    it('returns an ascending range, omitting days with no attempts', async () => {
      const range = await harness.data.blockAttempts.getRange(
        '2026-06-09',
        '2026-06-13',
      );
      expect(range.map(d => [d.localDate, d.attemptCount])).toEqual([
        ['2026-06-10', 2],
        ['2026-06-12', 5],
      ]);
    });

    it('sums a range, returning 0 when empty', async () => {
      expect(
        await harness.data.blockAttempts.totalInRange(
          '2026-06-01',
          '2026-06-30',
        ),
      ).toBe(8);
      expect(
        await harness.data.blockAttempts.totalInRange(
          '2026-07-01',
          '2026-07-31',
        ),
      ).toBe(0);
    });
  });

  describe('timezone handling', () => {
    it('tallies against the local day, not the UTC day', async () => {
      // 23:30 local on the 15th is already the 16th in UTC.
      harness.time.setNow('2026-06-16T03:30:00Z');
      const day = await harness.data.blockAttempts.record();
      expect(day.localDate).toBe('2026-06-15');
    });

    it('does not duplicate a day when the user travels within the same date', async () => {
      harness.time.setNow('2026-03-10T16:00:00Z');
      harness.time.setTimeZone('Asia/Tokyo');
      await harness.data.blockAttempts.record(); // 2026-03-11 in Tokyo

      harness.time.setTimeZone('Australia/Sydney');
      const afterFlight = await harness.data.blockAttempts.record(); // still 03-11

      expect(afterFlight.localDate).toBe('2026-03-11');
      expect(afterFlight.attemptCount).toBe(2);
      expect(
        await harness.data.blockAttempts.getRange('2026-03-01', '2026-03-31'),
      ).toHaveLength(1);
    });
  });
});
