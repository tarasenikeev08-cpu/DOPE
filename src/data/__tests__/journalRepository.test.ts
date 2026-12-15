import {
  createTestDataLayer,
  type TestDataLayer,
} from '../testing/createTestDataLayer';

describe('JournalRepository', () => {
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
    it('creates an entry keyed to today in the active zone', async () => {
      const entry = await harness.data.journal.upsert({
        mood: 4,
        focusRating: 3,
        urgeIntensity: 1,
        triggers: ['boredom', 'commute'],
        note: 'ok day',
      });

      // 12:00Z is 08:00 in New York, so the local day is the 15th.
      expect(entry.localDate).toBe('2026-06-15');
      expect(entry.mood).toBe(4);
      expect(entry.focusRating).toBe(3);
      expect(entry.urgeIntensity).toBe(1);
      expect(entry.triggers).toEqual(['boredom', 'commute']);
      expect(entry.note).toBe('ok day');
      expect(entry.timeZone).toBe('America/New_York');
      expect(entry.utcOffsetMinutes).toBe(-240); // EDT
      expect(entry.recordedAtMs).toBe(Date.parse('2026-06-15T12:00:00Z'));
    });

    it('accepts an explicit local date', async () => {
      const entry = await harness.data.journal.upsert({
        localDate: '2026-01-02',
        mood: 2,
      });
      expect(entry.localDate).toBe('2026-01-02');
    });

    it('defaults triggers to an empty array and optional fields to null', async () => {
      const entry = await harness.data.journal.upsert({ mood: 3 });
      expect(entry.triggers).toEqual([]);
      expect(entry.focusRating).toBeNull();
      expect(entry.urgeIntensity).toBeNull();
      expect(entry.note).toBeNull();
    });

    it('is a merge: omitted fields keep their stored value', async () => {
      await harness.data.journal.upsert({ mood: 4, triggers: ['stress'] });

      harness.time.advanceMs(60_000);
      const merged = await harness.data.journal.upsert({ note: 'added later' });

      expect(merged.mood).toBe(4);
      expect(merged.triggers).toEqual(['stress']);
      expect(merged.note).toBe('added later');
    });

    it('treats explicit null as "clear this field"', async () => {
      await harness.data.journal.upsert({ mood: 4, note: 'temporary' });
      const cleared = await harness.data.journal.upsert({ note: null });

      expect(cleared.note).toBeNull();
      expect(cleared.mood).toBe(4); // untouched
    });

    it('keeps the original recordedAtMs but advances updatedAtMs', async () => {
      const first = await harness.data.journal.upsert({ mood: 3 });

      harness.time.advanceMs(3_600_000);
      const second = await harness.data.journal.upsert({ mood: 5 });

      expect(second.recordedAtMs).toBe(first.recordedAtMs);
      expect(second.updatedAtMs).toBe(first.updatedAtMs + 3_600_000);
      expect(second.mood).toBe(5);
    });

    it('never creates a second row for the same local day', async () => {
      await harness.data.journal.upsert({ mood: 1 });
      await harness.data.journal.upsert({ mood: 2 });
      await harness.data.journal.upsert({ mood: 3 });

      expect(
        await harness.data.journal.countInRange('2026-01-01', '2026-12-31'),
      ).toBe(1);
    });
  });

  describe('validation', () => {
    it('rejects out-of-range ratings', async () => {
      // 1–10 on every rating since migration 003. Urges included: 0 used to be
      // their floor and is now below it, because the slider has no zero and 1
      // is what "none" means.
      for (const bad of [0, 11, -1, 100]) {
        await expect(harness.data.journal.upsert({ mood: bad })).rejects.toThrow(
          RangeError,
        );
        await expect(
          harness.data.journal.upsert({ focusRating: bad }),
        ).rejects.toThrow(RangeError);
        await expect(
          harness.data.journal.upsert({ urgeIntensity: bad }),
        ).rejects.toThrow(RangeError);
      }
    });

    it('accepts the whole 1-10 range on every rating', async () => {
      for (let rating = 1; rating <= 10; rating += 1) {
        await expect(
          harness.data.journal.upsert({
            mood: rating,
            focusRating: rating,
            urgeIntensity: rating,
          }),
        ).resolves.toBeDefined();
      }
    });

    it('rejects non-integer ratings', async () => {
      await expect(harness.data.journal.upsert({ mood: 3.5 })).rejects.toThrow(
        RangeError,
      );
    });

    it('rejects an invalid local date', async () => {
      await expect(
        harness.data.journal.upsert({ localDate: '2026-02-30', mood: 3 }),
      ).rejects.toThrow(RangeError);
      await expect(
        harness.data.journal.getByDate('not-a-date'),
      ).rejects.toThrow(RangeError);
    });

    it('writes nothing when validation fails', async () => {
      await harness.data.journal.upsert({ mood: 4 });
      await expect(harness.data.journal.upsert({ mood: 99 })).rejects.toThrow();

      const entry = await harness.data.journal.getToday();
      expect(entry?.mood).toBe(4);
    });
  });

  describe('read path', () => {
    beforeEach(async () => {
      for (const [localDate, mood] of [
        ['2026-06-10', 1],
        ['2026-06-12', 2],
        ['2026-06-15', 3],
        ['2026-06-20', 4],
      ] as const) {
        await harness.data.journal.upsert({ localDate, mood });
      }
    });

    it('returns null for a day with no entry', async () => {
      expect(await harness.data.journal.getByDate('2026-06-11')).toBeNull();
    });

    it('reads today via the clock', async () => {
      const today = await harness.data.journal.getToday();
      expect(today?.localDate).toBe('2026-06-15');
      expect(today?.mood).toBe(3);
    });

    it('returns an inclusive range in ascending date order', async () => {
      const range = await harness.data.journal.getRange(
        '2026-06-12',
        '2026-06-15',
      );
      expect(range.map(e => e.localDate)).toEqual(['2026-06-12', '2026-06-15']);
    });

    it('excludes entries outside the range', async () => {
      const range = await harness.data.journal.getRange(
        '2026-06-11',
        '2026-06-19',
      );
      expect(range.map(e => e.localDate)).toEqual(['2026-06-12', '2026-06-15']);
    });

    it('returns an empty array for a range with no entries', async () => {
      expect(
        await harness.data.journal.getRange('2026-07-01', '2026-07-31'),
      ).toEqual([]);
    });

    it('returns recent entries newest first, honouring the limit', async () => {
      const recent = await harness.data.journal.getRecent(2);
      expect(recent.map(e => e.localDate)).toEqual([
        '2026-06-20',
        '2026-06-15',
      ]);
    });

    it('reports presence and counts', async () => {
      expect(await harness.data.journal.hasEntry('2026-06-12')).toBe(true);
      expect(await harness.data.journal.hasEntry('2026-06-13')).toBe(false);
      expect(
        await harness.data.journal.countInRange('2026-06-01', '2026-06-30'),
      ).toBe(4);
      expect(
        await harness.data.journal.countInRange('2026-06-13', '2026-06-14'),
      ).toBe(0);
    });

    it('deletes, reporting whether a row was removed', async () => {
      expect(await harness.data.journal.delete('2026-06-12')).toBe(true);
      expect(await harness.data.journal.delete('2026-06-12')).toBe(false);
      expect(await harness.data.journal.getByDate('2026-06-12')).toBeNull();
    });
  });

  describe('days can be missing (the check-in is skippable)', () => {
    it('leaves gaps rather than inventing empty entries', async () => {
      await harness.data.journal.upsert({ localDate: '2026-06-01', mood: 3 });
      await harness.data.journal.upsert({ localDate: '2026-06-04', mood: 4 });

      const range = await harness.data.journal.getRange(
        '2026-06-01',
        '2026-06-05',
      );
      expect(range.map(e => e.localDate)).toEqual(['2026-06-01', '2026-06-04']);
    });
  });

  describe('DST', () => {
    it('writes to the correct local day either side of spring forward', async () => {
      // 01:30 EST on the 8th, before the 2am jump.
      harness.time.setNow('2026-03-08T06:30:00Z');
      const before = await harness.data.journal.upsert({ mood: 2 });
      expect(before.localDate).toBe('2026-03-08');
      expect(before.utcOffsetMinutes).toBe(-300); // EST

      // 23:30 EDT, still the 8th locally but already the 9th in UTC.
      harness.time.setNow('2026-03-09T03:30:00Z');
      const after = await harness.data.journal.upsert({ mood: 5 });
      expect(after.localDate).toBe('2026-03-08');
      expect(after.utcOffsetMinutes).toBe(-240); // EDT

      // Same local day on a 23-hour date: still exactly one row.
      expect(
        await harness.data.journal.countInRange('2026-03-01', '2026-03-31'),
      ).toBe(1);
      expect((await harness.data.journal.getByDate('2026-03-08'))?.mood).toBe(
        5,
      );
    });

    it('keeps the 25-hour fall-back day as a single row', async () => {
      // 01:30 EDT (first pass through the repeated hour).
      harness.time.setNow('2026-11-01T05:30:00Z');
      await harness.data.journal.upsert({ mood: 3 });
      // 01:30 EST (second pass through the same wall-clock time).
      harness.time.setNow('2026-11-01T06:30:00Z');
      const second = await harness.data.journal.upsert({ note: 'later' });

      expect(second.localDate).toBe('2026-11-01');
      expect(second.mood).toBe(3); // merged, not a new row
      expect(
        await harness.data.journal.countInRange('2026-11-01', '2026-11-01'),
      ).toBe(1);
    });
  });

  describe('travelling across timezones', () => {
    it('merges into one row when the local date is unchanged by the flight', async () => {
      // 2026-03-11 01:00 in Tokyo.
      harness.time.setNow('2026-03-10T16:00:00Z');
      harness.time.setTimeZone('Asia/Tokyo');
      const inTokyo = await harness.data.journal.upsert({ mood: 2 });
      expect(inTokyo.localDate).toBe('2026-03-11');

      // Land in Sydney (+11): same instant is still 2026-03-11 locally.
      harness.time.setTimeZone('Australia/Sydney');
      const inSydney = await harness.data.journal.upsert({ note: 'landed' });

      expect(inSydney.localDate).toBe('2026-03-11');
      expect(inSydney.mood).toBe(2); // merged into the existing day
      expect(inSydney.timeZone).toBe('Australia/Sydney');
      // Crucially: ONE row, not a duplicate.
      expect(
        await harness.data.journal.countInRange('2026-03-01', '2026-03-31'),
      ).toBe(1);
    });

    it('writes to the genuinely different local day when crossing the dateline west', async () => {
      // Tokyo: already 2026-03-11.
      harness.time.setNow('2026-03-10T16:00:00Z');
      harness.time.setTimeZone('Asia/Tokyo');
      await harness.data.journal.upsert({ mood: 2 });

      // Fly east to Los Angeles, where the same instant is still the 10th.
      harness.time.setTimeZone('America/Los_Angeles');
      const inLa = await harness.data.journal.upsert({ mood: 5 });

      // The user really is living the 10th again — a separate day, correctly.
      expect(inLa.localDate).toBe('2026-03-10');
      expect(inLa.mood).toBe(5);

      const rows = await harness.data.journal.getRange(
        '2026-03-01',
        '2026-03-31',
      );
      expect(rows.map(r => r.localDate)).toEqual(['2026-03-10', '2026-03-11']);
      // Two distinct days, and neither overwrote the other.
      expect(rows.map(r => r.mood)).toEqual([5, 2]);
    });

    it('records the zone each entry was written in', async () => {
      harness.time.setTimeZone('Asia/Tokyo');
      await harness.data.journal.upsert({ localDate: '2026-04-01', mood: 3 });
      harness.time.setTimeZone('Europe/London');
      await harness.data.journal.upsert({ localDate: '2026-04-02', mood: 3 });

      const rows = await harness.data.journal.getRange(
        '2026-04-01',
        '2026-04-02',
      );
      expect(rows.map(r => r.timeZone)).toEqual([
        'Asia/Tokyo',
        'Europe/London',
      ]);
      expect(rows.map(r => r.utcOffsetMinutes)).toEqual([540, 60]);
    });
  });

  describe('getTriggerSummary (SQL aggregation)', () => {
    beforeEach(async () => {
      await harness.data.journal.upsert({
        localDate: '2026-06-10',
        urgeIntensity: 4,
        triggers: ['Stress', 'Tired'],
      });
      await harness.data.journal.upsert({
        localDate: '2026-06-11',
        urgeIntensity: 2,
        triggers: ['Stress'],
      });
      await harness.data.journal.upsert({
        localDate: '2026-06-12',
        urgeIntensity: 1,
        triggers: ['Boredom', 'Stress'],
      });
      // An entry with no tags and no urge rating at all.
      await harness.data.journal.upsert({ localDate: '2026-06-13', mood: 3 });
      // Outside the range under test.
      await harness.data.journal.upsert({
        localDate: '2026-07-01',
        triggers: ['Commute'],
      });
    });

    it('counts tags across the range, most frequent first', async () => {
      const summary = await harness.data.journal.getTriggerSummary(
        '2026-06-10',
        '2026-06-13',
      );
      expect(summary.topTriggers).toEqual([
        { trigger: 'Stress', count: 3 },
        { trigger: 'Boredom', count: 1 },
        { trigger: 'Tired', count: 1 },
      ]);
    });

    it('excludes tags outside the range', async () => {
      const summary = await harness.data.journal.getTriggerSummary(
        '2026-06-10',
        '2026-06-13',
      );
      expect(summary.topTriggers.map(t => t.trigger)).not.toContain('Commute');
    });

    it('honours the limit', async () => {
      const summary = await harness.data.journal.getTriggerSummary(
        '2026-06-10',
        '2026-06-13',
        { limit: 2 },
      );
      expect(summary.topTriggers).toHaveLength(2);
      expect(summary.topTriggers[0].trigger).toBe('Stress');
    });

    it('counts entries and tagged entries', async () => {
      const summary = await harness.data.journal.getTriggerSummary(
        '2026-06-10',
        '2026-06-13',
      );
      expect(summary.entryCount).toBe(4);
      expect(summary.taggedEntryCount).toBe(3);
    });

    it('averages urge intensity over entries that recorded one', async () => {
      const summary = await harness.data.journal.getTriggerSummary(
        '2026-06-10',
        '2026-06-13',
      );
      // (4 + 2 + 1) / 3 — the untagged entry recorded no urge value at all,
      // and the former 0 is now 1, which is what "none" means on this scale.
      expect(summary.averageUrgeIntensity).toBeCloseTo(7 / 3, 5);
    });

    it('is empty and null-averaged for a range with no entries', async () => {
      const summary = await harness.data.journal.getTriggerSummary(
        '2026-01-01',
        '2026-01-31',
      );
      expect(summary).toEqual({
        entryCount: 0,
        taggedEntryCount: 0,
        averageUrgeIntensity: null,
        topTriggers: [],
      });
    });

    it('survives a corrupt triggers column instead of throwing', async () => {
      await harness.driver.execute(
        'UPDATE journal_entries SET triggers = ? WHERE local_date = ?',
        ['{not json', '2026-06-11'],
      );
      const summary = await harness.data.journal.getTriggerSummary(
        '2026-06-10',
        '2026-06-13',
      );
      // The corrupt row is skipped; the rest still aggregate.
      expect(summary.topTriggers).toEqual([
        { trigger: 'Stress', count: 2 },
        { trigger: 'Boredom', count: 1 },
        { trigger: 'Tired', count: 1 },
      ]);
    });
  });
});
