/**
 * Activity repository against real SQLite.
 *
 * The assertions that matter most are the ones about the SPAN: a multi-day
 * practice is a start, an end, and a record per day — the thing the brief
 * said must not be a flag — and the ones proving history survives giving up.
 */
import {
  createTestDataLayer,
  type TestDataLayer,
} from '../testing/createTestDataLayer';
import { addLocalDays, type LocalDate } from '../time/localDay';
import { LATEST_SCHEMA_VERSION } from '../migrations';

const TODAY = '2026-12-12';
const day = (offset: number): LocalDate => addLocalDays(TODAY, offset);

describe('activityRepository', () => {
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

  describe('migration', () => {
    it('ships the activity tables at the latest version', async () => {
      expect(await harness.data.schemaVersion()).toBe(LATEST_SCHEMA_VERSION);
      expect(LATEST_SCHEMA_VERSION).toBeGreaterThanOrEqual(2);

      const counts = await harness.data.countRecordsByTable();
      expect(Object.keys(counts)).toEqual(
        expect.arrayContaining([
          'activity_adoptions',
          'activity_logs',
          'activity_dismissals',
        ]),
      );
    });

    it('is included in the delete-everything sweep', async () => {
      await harness.data.activities.adopt({
        activityId: 'water_on_waking',
        tier: 'two_minute',
      });
      await harness.data.activities.dismiss('fifty_push_ups');
      expect(await harness.data.countAllRecords()).toBeGreaterThan(0);

      await harness.data.resetAllData();
      expect(await harness.data.countAllRecords()).toBe(0);
    });
  });

  describe('adopting', () => {
    it('records a single-day practice with no span', async () => {
      const adoption = await harness.data.activities.adopt({
        activityId: 'fifty_push_ups',
        tier: 'one_day',
      });

      expect(adoption.startedOn).toBe(TODAY);
      expect(adoption.endsOn).toBeNull();
      expect(adoption.status).toBe('active');
    });

    it('records a multi-day practice with a start and an end', async () => {
      const adoption = await harness.data.activities.adopt({
        activityId: 'three_days_water_only',
        tier: 'multi_day',
        endsOn: day(2),
      });

      expect(adoption.startedOn).toBe(TODAY);
      expect(adoption.endsOn).toBe(day(2));
    });

    it('refuses a multi-day practice with no end', async () => {
      await expect(
        harness.data.activities.adopt({
          activityId: 'three_days_water_only',
          tier: 'multi_day',
        }),
      ).rejects.toThrow(/needs an end date/i);
    });

    it('refuses an end date on a tier that has no span', async () => {
      await expect(
        harness.data.activities.adopt({
          activityId: 'fifty_push_ups',
          tier: 'one_day',
          endsOn: day(2),
        }),
      ).rejects.toThrow(/no span/i);
    });

    it('refuses an end before the start', async () => {
      await expect(
        harness.data.activities.adopt({
          activityId: 'three_days_water_only',
          tier: 'multi_day',
          endsOn: day(-3),
        }),
      ).rejects.toThrow(RangeError);
    });

    it('refuses to run the same practice twice at once', async () => {
      await harness.data.activities.adopt({
        activityId: 'water_on_waking',
        tier: 'two_minute',
      });

      await expect(
        harness.data.activities.adopt({
          activityId: 'water_on_waking',
          tier: 'two_minute',
        }),
      ).rejects.toThrow(/already running/i);
    });

    it('allows re-adopting one that finished', async () => {
      const first = await harness.data.activities.adopt({
        activityId: 'water_on_waking',
        tier: 'two_minute',
      });
      await harness.data.activities.setAdoptionStatus(first.id, 'completed');

      const second = await harness.data.activities.adopt({
        activityId: 'water_on_waking',
        tier: 'two_minute',
      });
      expect(second.id).not.toBe(first.id);
      expect(await harness.data.activities.listAdoptions()).toHaveLength(2);
    });
  });

  describe('a multi-day practice is a span of days, not a flag', () => {
    async function seedSpan() {
      return harness.data.activities.adopt({
        activityId: 'three_days_water_only',
        tier: 'multi_day',
        endsOn: day(2),
      });
    }

    it('keeps one record per day, each kept or missed', async () => {
      const adoption = await seedSpan();

      await harness.data.activities.logDay(adoption.id, 'kept');
      await harness.data.activities.logDay(adoption.id, 'missed', {
        localDate: day(1),
      });
      await harness.data.activities.logDay(adoption.id, 'kept', {
        localDate: day(2),
      });

      const logs = await harness.data.activities.getLogsInRange(TODAY, day(2));
      expect(logs.map(log => [log.localDate, log.status])).toEqual([
        [TODAY, 'kept'],
        [day(1), 'missed'],
        [day(2), 'kept'],
      ]);
      expect(await harness.data.activities.countKeptDays(adoption.id)).toBe(2);
    });

    it('treats an unlogged day as absent, not as missed', async () => {
      const adoption = await seedSpan();
      await harness.data.activities.logDay(adoption.id, 'kept');

      const logs = await harness.data.activities.getLogsInRange(TODAY, day(2));
      expect(logs).toHaveLength(1);
      expect(logs.map(log => log.localDate)).not.toContain(day(1));
    });

    it('lets a day be corrected rather than duplicated', async () => {
      const adoption = await seedSpan();
      await harness.data.activities.logDay(adoption.id, 'missed');
      await harness.data.activities.logDay(adoption.id, 'kept');

      const logs = await harness.data.activities.getLogsForDate(TODAY);
      expect(logs).toHaveLength(1);
      expect(logs[0].status).toBe('kept');
    });

    it('lets a day be un-recorded again', async () => {
      const adoption = await seedSpan();
      await harness.data.activities.logDay(adoption.id, 'kept');

      expect(await harness.data.activities.clearDay(adoption.id, TODAY)).toBe(
        true,
      );
      expect(await harness.data.activities.getLogsForDate(TODAY)).toEqual([]);
    });

    it('refuses a day outside the committed span', async () => {
      const adoption = await seedSpan();

      await expect(
        harness.data.activities.logDay(adoption.id, 'kept', {
          localDate: day(-1),
        }),
      ).rejects.toThrow(/before/i);
      await expect(
        harness.data.activities.logDay(adoption.id, 'kept', {
          localDate: day(3),
        }),
      ).rejects.toThrow(/after/i);
    });

    it('appears in today’s list only while the span covers today', async () => {
      await seedSpan();

      expect(await harness.data.activities.listActiveOn(TODAY)).toHaveLength(1);
      expect(await harness.data.activities.listActiveOn(day(2))).toHaveLength(
        1,
      );
      expect(await harness.data.activities.listActiveOn(day(3))).toHaveLength(
        0,
      );
    });

    it('closes itself out once the span has passed', async () => {
      const adoption = await seedSpan();

      expect(await harness.data.activities.closeFinishedAdoptions(day(3))).toBe(
        1,
      );
      expect(
        (await harness.data.activities.getAdoption(adoption.id))?.status,
      ).toBe('completed');
      // Idempotent: a second sweep finds nothing left to close.
      expect(await harness.data.activities.closeFinishedAdoptions(day(3))).toBe(
        0,
      );
    });

    it('does not close one that is still running', async () => {
      await seedSpan();
      expect(await harness.data.activities.closeFinishedAdoptions(day(1))).toBe(
        0,
      );
    });
  });

  describe('giving up keeps the history', () => {
    it('abandons without deleting the adoption or its days', async () => {
      const adoption = await harness.data.activities.adopt({
        activityId: 'five_days_walking',
        tier: 'multi_day',
        endsOn: day(4),
      });
      await harness.data.activities.logDay(adoption.id, 'kept');
      await harness.data.activities.logDay(adoption.id, 'kept', {
        localDate: day(1),
      });

      await harness.data.activities.setAdoptionStatus(adoption.id, 'abandoned');

      // The record of what actually happened is exactly what part 2 needs.
      expect(await harness.data.activities.getAdoption(adoption.id)).toEqual(
        expect.objectContaining({ status: 'abandoned' }),
      );
      expect(await harness.data.activities.countKeptDays(adoption.id)).toBe(2);
      expect(
        await harness.data.activities.getLogsInRange(TODAY, day(4)),
      ).toHaveLength(2);
    });

    it('drops an abandoned practice off today’s list', async () => {
      const adoption = await harness.data.activities.adopt({
        activityId: 'day_without_social',
        tier: 'one_day',
      });
      await harness.data.activities.setAdoptionStatus(adoption.id, 'abandoned');

      expect(await harness.data.activities.listActiveOn(TODAY)).toEqual([]);
    });
  });

  describe('the shape part 2 consumes', () => {
    it('joins the activity id and tier onto every log row', async () => {
      const adoption = await harness.data.activities.adopt({
        activityId: 'three_days_no_social',
        tier: 'multi_day',
        endsOn: day(2),
      });
      await harness.data.activities.logDay(adoption.id, 'kept');

      const [log] = await harness.data.activities.getLogsInRange(TODAY, day(2));
      expect(log).toEqual(
        expect.objectContaining({
          adoptionId: adoption.id,
          activityId: 'three_days_no_social',
          tier: 'multi_day',
          localDate: TODAY,
          status: 'kept',
        }),
      );
    });

    it('returns a range ascending by day, across several practices', async () => {
      const a = await harness.data.activities.adopt({
        activityId: 'water_on_waking',
        tier: 'two_minute',
      });
      const b = await harness.data.activities.adopt({
        activityId: 'five_days_walking',
        tier: 'multi_day',
        endsOn: day(4),
      });

      await harness.data.activities.logDay(b.id, 'kept', { localDate: day(1) });
      await harness.data.activities.logDay(a.id, 'kept');

      const logs = await harness.data.activities.getLogsInRange(TODAY, day(4));
      expect(logs.map(log => log.localDate)).toEqual([TODAY, day(1)]);
    });

    it('returns an empty range rather than failing', async () => {
      expect(
        await harness.data.activities.getLogsInRange(day(-30), day(-20)),
      ).toEqual([]);
    });
  });

  describe('dismissals', () => {
    it('records one, and is idempotent', async () => {
      await harness.data.activities.dismiss('fifty_push_ups');
      await harness.data.activities.dismiss('fifty_push_ups');

      expect(await harness.data.activities.listDismissedIds()).toEqual([
        'fifty_push_ups',
      ]);
    });

    it('lists several, newest first', async () => {
      await harness.data.activities.dismiss('fifty_push_ups');
      harness.time.setNow(`${TODAY}T13:00:00Z`);
      await harness.data.activities.dismiss('cook_one_meal');

      expect(
        (await harness.data.activities.listDismissals()).map(d => d.activityId),
      ).toEqual(['cook_one_meal', 'fifty_push_ups']);
    });
  });
});
