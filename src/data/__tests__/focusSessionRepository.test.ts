import {
  createTestDataLayer,
  type TestDataLayer,
} from '../testing/createTestDataLayer';

const MINUTE = 60_000;

describe('FocusSessionRepository', () => {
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

  describe('start / end lifecycle', () => {
    it('starts an open session keyed to the local day it began', async () => {
      const session = await harness.data.focusSessions.start({
        kind: 'soundwave',
        trackId: 'deep-40hz',
      });

      expect(session.id).toMatch(/^fs_/);
      expect(session.localDate).toBe('2026-06-15');
      expect(session.startedAtMs).toBe(Date.parse('2026-06-15T12:00:00Z'));
      expect(session.endedAtMs).toBeNull();
      expect(session.durationMs).toBeNull();
      expect(session.kind).toBe('soundwave');
      expect(session.trackId).toBe('deep-40hz');
      expect(session.timeZone).toBe('America/New_York');
    });

    it('exposes the open session and clears it once ended', async () => {
      const started = await harness.data.focusSessions.start({
        kind: 'focus_block',
      });
      expect((await harness.data.focusSessions.getOpenSession())?.id).toBe(
        started.id,
      );

      harness.time.advanceMs(25 * MINUTE);
      await harness.data.focusSessions.end(started.id);

      expect(await harness.data.focusSessions.getOpenSession()).toBeNull();
    });

    it('records duration on end', async () => {
      const started = await harness.data.focusSessions.start({
        kind: 'soundwave',
      });
      harness.time.advanceMs(25 * MINUTE);
      const ended = await harness.data.focusSessions.end(started.id);

      expect(ended.endedAtMs).toBe(started.startedAtMs + 25 * MINUTE);
      expect(ended.durationMs).toBe(25 * MINUTE);
    });

    it('accepts an explicit end instant', async () => {
      const started = await harness.data.focusSessions.start({
        kind: 'soundwave',
      });
      const ended = await harness.data.focusSessions.end(started.id, {
        endedAtMs: started.startedAtMs + 90 * MINUTE,
      });
      expect(ended.durationMs).toBe(90 * MINUTE);
    });

    it('refuses a second concurrent session', async () => {
      await harness.data.focusSessions.start({ kind: 'soundwave' });
      await expect(
        harness.data.focusSessions.start({ kind: 'focus_block' }),
      ).rejects.toThrow(/already running/);

      // The failed start left nothing behind.
      expect(
        await harness.data.focusSessions.listByDate('2026-06-15'),
      ).toHaveLength(1);
    });

    it('allows a new session once the previous one ended', async () => {
      const first = await harness.data.focusSessions.start({
        kind: 'soundwave',
      });
      harness.time.advanceMs(MINUTE);
      await harness.data.focusSessions.end(first.id);

      const second = await harness.data.focusSessions.start({
        kind: 'focus_block',
      });
      expect(second.id).not.toBe(first.id);
    });

    it('rejects ending an unknown or already-ended session', async () => {
      await expect(harness.data.focusSessions.end('ghost')).rejects.toThrow(
        /No focus session/,
      );

      const session = await harness.data.focusSessions.start({
        kind: 'soundwave',
      });
      harness.time.advanceMs(MINUTE);
      await harness.data.focusSessions.end(session.id);

      await expect(harness.data.focusSessions.end(session.id)).rejects.toThrow(
        /already ended/,
      );
    });

    it('rejects an end instant before the start', async () => {
      const session = await harness.data.focusSessions.start({
        kind: 'soundwave',
      });
      await expect(
        harness.data.focusSessions.end(session.id, {
          endedAtMs: session.startedAtMs - 1,
        }),
      ).rejects.toThrow(RangeError);
    });

    it('rejects an unknown kind', async () => {
      await expect(
        // @ts-expect-error — exercising the runtime guard
        harness.data.focusSessions.start({ kind: 'podcast' }),
      ).rejects.toThrow(/Unknown focus session kind/);
    });

    it('deletes a session', async () => {
      const session = await harness.data.focusSessions.start({
        kind: 'soundwave',
      });
      expect(await harness.data.focusSessions.delete(session.id)).toBe(true);
      expect(await harness.data.focusSessions.delete(session.id)).toBe(false);
      expect(await harness.data.focusSessions.getById(session.id)).toBeNull();
    });
  });

  describe('day attribution', () => {
    it('attributes a session to the day it STARTED, even if it ends next day', async () => {
      // 23:30 local on the 15th.
      harness.time.setNow('2026-06-16T03:30:00Z');
      const session = await harness.data.focusSessions.start({
        kind: 'soundwave',
      });
      expect(session.localDate).toBe('2026-06-15');

      // Ends at 00:30 local on the 16th.
      harness.time.advanceMs(60 * MINUTE);
      const ended = await harness.data.focusSessions.end(session.id);

      // Still counted against the 15th — one session, not split across days.
      expect(ended.localDate).toBe('2026-06-15');
      expect(
        await harness.data.focusSessions.totalMsForDate('2026-06-15'),
      ).toBe(60 * MINUTE);
      expect(
        await harness.data.focusSessions.totalMsForDate('2026-06-16'),
      ).toBe(0);
    });

    it('uses the active zone when deriving the day key', async () => {
      harness.time.setNow('2026-03-10T16:00:00Z');
      harness.time.setTimeZone('Asia/Tokyo');
      const inTokyo = await harness.data.focusSessions.start({
        kind: 'soundwave',
      });
      expect(inTokyo.localDate).toBe('2026-03-11');

      harness.time.advanceMs(MINUTE);
      await harness.data.focusSessions.end(inTokyo.id);

      harness.time.setTimeZone('America/Los_Angeles');
      const inLa = await harness.data.focusSessions.start({
        kind: 'soundwave',
      });
      expect(inLa.localDate).toBe('2026-03-10');
    });

    it('is correct across a 23-hour spring-forward day', async () => {
      // 01:30 EST, before the jump.
      harness.time.setNow('2026-03-08T06:30:00Z');
      const before = await harness.data.focusSessions.start({
        kind: 'soundwave',
      });
      harness.time.advanceMs(10 * MINUTE);
      await harness.data.focusSessions.end(before.id);

      // 23:00 EDT the same local day.
      harness.time.setNow('2026-03-09T03:00:00Z');
      const after = await harness.data.focusSessions.start({
        kind: 'soundwave',
      });
      harness.time.advanceMs(20 * MINUTE);
      await harness.data.focusSessions.end(after.id);

      expect(before.localDate).toBe('2026-03-08');
      expect(after.localDate).toBe('2026-03-08');
      expect(
        await harness.data.focusSessions.totalMsForDate('2026-03-08'),
      ).toBe(30 * MINUTE);
    });
  });

  describe('queries and aggregation', () => {
    async function record(
      startedAt: string,
      minutes: number,
      kind: 'soundwave' | 'focus_block' = 'soundwave',
    ) {
      harness.time.setNow(startedAt);
      const session = await harness.data.focusSessions.start({ kind });
      harness.time.advanceMs(minutes * MINUTE);
      await harness.data.focusSessions.end(session.id);
      return session;
    }

    it('lists a day in start order', async () => {
      await record('2026-06-15T13:00:00Z', 10);
      await record('2026-06-15T15:00:00Z', 20);

      const sessions = await harness.data.focusSessions.listByDate(
        '2026-06-15',
      );
      expect(sessions.map(s => s.durationMs)).toEqual([
        10 * MINUTE,
        20 * MINUTE,
      ]);
    });

    it('sums per-day totals over a range, omitting empty days', async () => {
      await record('2026-06-14T13:00:00Z', 15);
      await record('2026-06-15T13:00:00Z', 10);
      await record('2026-06-15T15:00:00Z', 20);
      // Outside the range:
      await record('2026-06-20T13:00:00Z', 99);

      const totals = await harness.data.focusSessions.totalsByDate(
        '2026-06-13',
        '2026-06-16',
      );

      expect(totals).toEqual([
        { localDate: '2026-06-14', totalMs: 15 * MINUTE, sessionCount: 1 },
        { localDate: '2026-06-15', totalMs: 30 * MINUTE, sessionCount: 2 },
      ]);
    });

    it('excludes still-running sessions from totals', async () => {
      await record('2026-06-15T13:00:00Z', 10);
      harness.time.setNow('2026-06-15T16:00:00Z');
      await harness.data.focusSessions.start({ kind: 'soundwave' });

      expect(
        await harness.data.focusSessions.totalMsForDate('2026-06-15'),
      ).toBe(10 * MINUTE);
      const totals = await harness.data.focusSessions.totalsByDate(
        '2026-06-15',
        '2026-06-15',
      );
      expect(totals[0].sessionCount).toBe(1);
    });

    it('lists a range across days', async () => {
      await record('2026-06-14T13:00:00Z', 5);
      await record('2026-06-16T13:00:00Z', 5);

      const sessions = await harness.data.focusSessions.listRange(
        '2026-06-14',
        '2026-06-16',
      );
      expect(sessions.map(s => s.localDate)).toEqual([
        '2026-06-14',
        '2026-06-16',
      ]);
    });

    it('returns zero and empty results when there is no data', async () => {
      expect(
        await harness.data.focusSessions.totalMsForDate('2026-06-15'),
      ).toBe(0);
      expect(
        await harness.data.focusSessions.totalsByDate(
          '2026-06-01',
          '2026-06-30',
        ),
      ).toEqual([]);
    });
  });

  describe('totalInRange (SQL aggregation)', () => {
    async function record(startedAt: string, minutes: number) {
      harness.time.setNow(startedAt);
      const session = await harness.data.focusSessions.start({
        kind: 'soundwave',
      });
      harness.time.advanceMs(minutes * MINUTE);
      await harness.data.focusSessions.end(session.id);
    }

    it('sums duration and counts sessions across the range', async () => {
      await record('2026-06-14T13:00:00Z', 15);
      await record('2026-06-15T13:00:00Z', 10);
      await record('2026-06-15T15:00:00Z', 20);
      await record('2026-06-25T13:00:00Z', 99); // outside

      expect(
        await harness.data.focusSessions.totalInRange(
          '2026-06-13',
          '2026-06-16',
        ),
      ).toEqual({ totalMs: 45 * MINUTE, sessionCount: 3 });
    });

    it('returns zero for an empty range', async () => {
      expect(
        await harness.data.focusSessions.totalInRange(
          '2026-01-01',
          '2026-01-31',
        ),
      ).toEqual({ totalMs: 0, sessionCount: 0 });
    });

    it('ignores a still-running session', async () => {
      await record('2026-06-15T13:00:00Z', 10);
      harness.time.setNow('2026-06-15T18:00:00Z');
      await harness.data.focusSessions.start({ kind: 'soundwave' });

      expect(
        await harness.data.focusSessions.totalInRange(
          '2026-06-15',
          '2026-06-15',
        ),
      ).toEqual({ totalMs: 10 * MINUTE, sessionCount: 1 });
    });
  });
});
