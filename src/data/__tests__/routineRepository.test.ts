import {
  createTestDataLayer,
  type TestDataLayer,
} from '../testing/createTestDataLayer';
import { EVERY_DAY, WEEKDAYS_ONLY, WEEKDAY_BITS } from '../models';

describe('RoutineRepository', () => {
  let harness: TestDataLayer;

  beforeEach(async () => {
    harness = await createTestDataLayer({
      at: '2026-06-15T12:00:00Z', // a Monday
      timeZone: 'America/New_York',
    });
  });

  afterEach(async () => {
    await harness.dispose();
  });

  const morningBlock = {
    label: 'No-phone morning',
    kind: 'no_phone' as const,
    startMinute: 7 * 60,
    endMinute: 9 * 60,
  };

  describe('block configuration', () => {
    it('creates a block with generated id and sensible defaults', async () => {
      const block = await harness.data.routine.saveBlock(morningBlock);

      expect(block.id).toMatch(/^rb_/);
      expect(block.label).toBe('No-phone morning');
      expect(block.kind).toBe('no_phone');
      expect(block.startMinute).toBe(420);
      expect(block.endMinute).toBe(540);
      expect(block.daysOfWeek).toBe(EVERY_DAY);
      expect(block.isEnabled).toBe(true);
      expect(block.sortOrder).toBe(0);
      expect(block.createdAtMs).toBe(Date.parse('2026-06-15T12:00:00Z'));
    });

    it('appends new blocks in creation order', async () => {
      const a = await harness.data.routine.saveBlock(morningBlock);
      const b = await harness.data.routine.saveBlock({
        label: 'Deep work',
        kind: 'focus',
        startMinute: 600,
        endMinute: 720,
      });

      expect([a.sortOrder, b.sortOrder]).toEqual([0, 1]);
      const list = await harness.data.routine.listBlocks();
      expect(list.map(x => x.label)).toEqual(['No-phone morning', 'Deep work']);
    });

    it('updates in place when an id is supplied, preserving createdAtMs', async () => {
      const created = await harness.data.routine.saveBlock(morningBlock);
      harness.time.advanceMs(60_000);

      const updated = await harness.data.routine.saveBlock({
        id: created.id,
        label: 'No-phone morning (longer)',
        kind: 'no_phone',
        startMinute: 420,
        endMinute: 600,
      });

      expect(updated.id).toBe(created.id);
      expect(updated.label).toBe('No-phone morning (longer)');
      expect(updated.endMinute).toBe(600);
      expect(updated.createdAtMs).toBe(created.createdAtMs);
      expect(updated.updatedAtMs).toBe(created.updatedAtMs + 60_000);
      expect(await harness.data.routine.listBlocks()).toHaveLength(1);
    });

    it('rejects an update for an unknown id', async () => {
      await expect(
        harness.data.routine.saveBlock({ id: 'nope', ...morningBlock }),
      ).rejects.toThrow(/No routine block with id/);
    });

    it('hides disabled blocks unless asked for', async () => {
      const block = await harness.data.routine.saveBlock(morningBlock);
      await harness.data.routine.saveBlock({
        id: block.id,
        ...morningBlock,
        isEnabled: false,
      });

      expect(await harness.data.routine.listBlocks()).toHaveLength(0);
      expect(
        await harness.data.routine.listBlocks({ includeDisabled: true }),
      ).toHaveLength(1);
    });

    it('reorders blocks', async () => {
      const a = await harness.data.routine.saveBlock(morningBlock);
      const b = await harness.data.routine.saveBlock({
        label: 'Wind down',
        kind: 'wind_down',
        startMinute: 1_300,
        endMinute: 1_380,
      });

      await harness.data.routine.reorderBlocks([b.id, a.id]);

      const list = await harness.data.routine.listBlocks();
      expect(list.map(x => x.label)).toEqual(['Wind down', 'No-phone morning']);
    });

    it('deletes, reporting whether a row was removed', async () => {
      const block = await harness.data.routine.saveBlock(morningBlock);
      expect(await harness.data.routine.deleteBlock(block.id)).toBe(true);
      expect(await harness.data.routine.deleteBlock(block.id)).toBe(false);
      expect(await harness.data.routine.getBlock(block.id)).toBeNull();
    });

    it('validates the block shape', async () => {
      await expect(
        harness.data.routine.saveBlock({ ...morningBlock, label: '  ' }),
      ).rejects.toThrow(RangeError);
      await expect(
        harness.data.routine.saveBlock({ ...morningBlock, startMinute: -1 }),
      ).rejects.toThrow(RangeError);
      await expect(
        harness.data.routine.saveBlock({ ...morningBlock, endMinute: 1_441 }),
      ).rejects.toThrow(RangeError);
      await expect(
        harness.data.routine.saveBlock({
          ...morningBlock,
          startMinute: 600,
          endMinute: 600,
        }),
      ).rejects.toThrow(/must be after/);
      await expect(
        harness.data.routine.saveBlock({ ...morningBlock, daysOfWeek: 255 }),
      ).rejects.toThrow(RangeError);
      await expect(
        // @ts-expect-error — exercising the runtime guard
        harness.data.routine.saveBlock({ ...morningBlock, kind: 'nope' }),
      ).rejects.toThrow(/Unknown routine block kind/);
    });
  });

  describe('weekday scheduling', () => {
    it('only returns blocks scheduled for that date’s weekday', async () => {
      await harness.data.routine.saveBlock({
        ...morningBlock,
        label: 'Weekdays only',
        daysOfWeek: WEEKDAYS_ONLY,
      });
      await harness.data.routine.saveBlock({
        label: 'Sundays only',
        kind: 'custom',
        startMinute: 600,
        endMinute: 660,
        daysOfWeek: WEEKDAY_BITS.sunday,
      });

      // 2026-06-15 is a Monday, 2026-06-21 a Sunday.
      const monday = await harness.data.routine.listBlocksForDate('2026-06-15');
      expect(monday.map(b => b.label)).toEqual(['Weekdays only']);

      const sunday = await harness.data.routine.listBlocksForDate('2026-06-21');
      expect(sunday.map(b => b.label)).toEqual(['Sundays only']);
    });

    it('resolves the weekday identically regardless of timezone', async () => {
      await harness.data.routine.saveBlock({
        ...morningBlock,
        daysOfWeek: WEEKDAY_BITS.monday,
      });

      const inNewYork = await harness.data.routine.listBlocksForDate(
        '2026-06-15',
      );
      harness.time.setTimeZone('Pacific/Kiritimati');
      const inKiritimati = await harness.data.routine.listBlocksForDate(
        '2026-06-15',
      );

      // A calendar date's weekday is a property of the date, not the observer.
      expect(inKiritimati).toEqual(inNewYork);
      expect(inNewYork).toHaveLength(1);
    });
  });

  describe('per-day completions', () => {
    let blockId: string;

    beforeEach(async () => {
      blockId = (await harness.data.routine.saveBlock(morningBlock)).id;
    });

    it('records a completion against today by default', async () => {
      const completion = await harness.data.routine.setCompletion(
        blockId,
        'done',
      );

      expect(completion.localDate).toBe('2026-06-15');
      expect(completion.blockId).toBe(blockId);
      expect(completion.status).toBe('done');
      expect(completion.completedAtMs).toBe(Date.parse('2026-06-15T12:00:00Z'));
    });

    it('leaves completedAtMs null for skipped and missed', async () => {
      const skipped = await harness.data.routine.setCompletion(
        blockId,
        'skipped',
      );
      expect(skipped.completedAtMs).toBeNull();

      const missed = await harness.data.routine.setCompletion(
        blockId,
        'missed',
      );
      expect(missed.completedAtMs).toBeNull();
    });

    it('keeps one row per (day, block), overwriting status', async () => {
      await harness.data.routine.setCompletion(blockId, 'missed');
      await harness.data.routine.setCompletion(blockId, 'done');

      const completions = await harness.data.routine.getCompletions(
        '2026-06-15',
      );
      expect(completions).toHaveLength(1);
      expect(completions[0].status).toBe('done');
    });

    it('accepts an explicit date and keeps days separate', async () => {
      await harness.data.routine.setCompletion(blockId, 'done', {
        localDate: '2026-06-14',
      });
      await harness.data.routine.setCompletion(blockId, 'missed', {
        localDate: '2026-06-15',
      });

      expect(
        (await harness.data.routine.getCompletions('2026-06-14'))[0].status,
      ).toBe('done');
      expect(
        (await harness.data.routine.getCompletions('2026-06-15'))[0].status,
      ).toBe('missed');
    });

    it('rejects a completion for an unknown block', async () => {
      await expect(
        harness.data.routine.setCompletion('ghost', 'done'),
      ).rejects.toThrow(/No routine block with id/);
    });

    it('rejects an unknown status', async () => {
      await expect(
        // @ts-expect-error — exercising the runtime guard
        harness.data.routine.setCompletion(blockId, 'maybe'),
      ).rejects.toThrow(/Unknown completion status/);
    });

    it('clears a completion', async () => {
      await harness.data.routine.setCompletion(blockId, 'done');
      expect(
        await harness.data.routine.clearCompletion('2026-06-15', blockId),
      ).toBe(true);
      expect(
        await harness.data.routine.clearCompletion('2026-06-15', blockId),
      ).toBe(false);
      expect(
        await harness.data.routine.getCompletions('2026-06-15'),
      ).toHaveLength(0);
    });

    it('cascades completions away when the block is deleted', async () => {
      await harness.data.routine.setCompletion(blockId, 'done');
      await harness.data.routine.deleteBlock(blockId);

      expect(
        await harness.data.routine.getCompletions('2026-06-15'),
      ).toHaveLength(0);
    });

    it('reads a date range in ascending order', async () => {
      for (const localDate of ['2026-06-10', '2026-06-12', '2026-06-15']) {
        await harness.data.routine.setCompletion(blockId, 'done', {
          localDate,
        });
      }

      const range = await harness.data.routine.getCompletionsRange(
        '2026-06-11',
        '2026-06-15',
      );
      expect(range.map(c => c.localDate)).toEqual(['2026-06-12', '2026-06-15']);
    });
  });

  describe('adherence aggregation', () => {
    it('tallies statuses per day, omitting days with no records', async () => {
      const a = (await harness.data.routine.saveBlock(morningBlock)).id;
      const b = (
        await harness.data.routine.saveBlock({
          label: 'Deep work',
          kind: 'focus',
          startMinute: 600,
          endMinute: 720,
        })
      ).id;

      await harness.data.routine.setCompletion(a, 'done', {
        localDate: '2026-06-14',
      });
      await harness.data.routine.setCompletion(b, 'missed', {
        localDate: '2026-06-14',
      });
      await harness.data.routine.setCompletion(a, 'done', {
        localDate: '2026-06-15',
      });
      await harness.data.routine.setCompletion(b, 'skipped', {
        localDate: '2026-06-15',
      });

      const adherence = await harness.data.routine.getAdherence(
        '2026-06-13',
        '2026-06-16',
      );

      expect(adherence).toEqual([
        {
          localDate: '2026-06-14',
          done: 1,
          skipped: 0,
          missed: 1,
          recorded: 2,
        },
        {
          localDate: '2026-06-15',
          done: 1,
          skipped: 1,
          missed: 0,
          recorded: 2,
        },
      ]);
    });

    it('returns an empty array when nothing is recorded', async () => {
      expect(
        await harness.data.routine.getAdherence('2026-01-01', '2026-01-31'),
      ).toEqual([]);
    });
  });
});
