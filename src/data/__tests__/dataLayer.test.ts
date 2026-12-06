/**
 * Integration tests for the data layer facade: migration on open, "Delete my
 * data", and the cross-repository travel/DST behaviour that matters most.
 */
import { createDataLayer, LATEST_SCHEMA_VERSION } from '../index';
import { createNodeSqliteDriver } from '../testing/nodeSqliteDriver';
import {
  createTestDataLayer,
  type TestDataLayer,
} from '../testing/createTestDataLayer';
import { mutableTimeContext } from '../time/clock';
import { enumerateLocalDates } from '../time/localDay';

describe('createDataLayer', () => {
  it('migrates a fresh database to the latest version on open', async () => {
    const driver = createNodeSqliteDriver();
    try {
      const data = await createDataLayer({ driver });

      expect(data.migration.fromVersion).toBe(0);
      expect(data.migration.toVersion).toBe(LATEST_SCHEMA_VERSION);
      expect(await data.schemaVersion()).toBe(LATEST_SCHEMA_VERSION);
    } finally {
      await driver.close();
    }
  });

  it('is a no-op when reopening an already-migrated database', async () => {
    const driver = createNodeSqliteDriver();
    try {
      await createDataLayer({ driver });
      const reopened = await createDataLayer({ driver });

      expect(reopened.migration.applied).toEqual([]);
      expect(reopened.migration.fromVersion).toBe(LATEST_SCHEMA_VERSION);
    } finally {
      await driver.close();
    }
  });

  it('records migration history with the injected clock', async () => {
    const driver = createNodeSqliteDriver();
    try {
      const time = mutableTimeContext('2026-06-15T12:00:00Z', 'UTC');
      const data = await createDataLayer({ driver, time });

      const history = await data.migrationHistory();
      expect(history).toHaveLength(LATEST_SCHEMA_VERSION);
      expect(history[0]).toEqual({
        version: 1,
        name: 'initial_schema',
        appliedAtMs: Date.parse('2026-06-15T12:00:00Z'),
      });
    } finally {
      await driver.close();
    }
  });

  it('enables foreign keys (routine completions depend on them)', async () => {
    const driver = createNodeSqliteDriver();
    try {
      await createDataLayer({ driver });
      const { rows } = await driver.execute('PRAGMA foreign_keys');
      expect(rows[0].foreign_keys).toBe(1);
    } finally {
      await driver.close();
    }
  });

  it('persists across reopen on the same database file', async () => {
    // :memory: is per-connection, so reuse one driver to prove data survives a
    // second createDataLayer (i.e. an app relaunch against the same file).
    const driver = createNodeSqliteDriver();
    try {
      const first = await createDataLayer({
        driver,
        time: mutableTimeContext('2026-06-15T12:00:00Z', 'UTC'),
      });
      await first.journal.upsert({ mood: 4, note: 'survives' });

      const second = await createDataLayer({
        driver,
        time: mutableTimeContext('2026-06-16T12:00:00Z', 'UTC'),
      });
      const entry = await second.journal.getByDate('2026-06-15');

      expect(entry?.mood).toBe(4);
      expect(entry?.note).toBe('survives');
    } finally {
      await driver.close();
    }
  });
});

describe('resetAllData — "Delete my data"', () => {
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

  it('wipes every table but keeps the schema usable', async () => {
    const { data } = harness;

    // Populate every table.
    await data.journal.upsert({ mood: 4, triggers: ['stress'] });
    const block = await data.routine.saveBlock({
      label: 'Morning',
      kind: 'no_phone',
      startMinute: 420,
      endMinute: 540,
    });
    await data.routine.setCompletion(block.id, 'done');
    const session = await data.focusSessions.start({ kind: 'soundwave' });
    harness.time.advanceMs(60_000);
    await data.focusSessions.end(session.id);
    await data.blockAttempts.record({ count: 3 });
    await data.focusScores.save({ score: 70 });
    await data.settings.completeOnboarding();

    await data.resetAllData();

    expect(await data.journal.getByDate('2026-06-15')).toBeNull();
    expect(await data.routine.listBlocks()).toEqual([]);
    expect(await data.routine.getCompletions('2026-06-15')).toEqual([]);
    expect(await data.focusSessions.listByDate('2026-06-15')).toEqual([]);
    expect(await data.blockAttempts.getByDate('2026-06-15')).toBeNull();
    expect(await data.focusScores.getByDate('2026-06-15')).toBeNull();
    expect(await data.settings.isOnboardingCompleted()).toBe(false);

    // Schema still intact, so the app keeps working afterwards.
    expect(await data.schemaVersion()).toBe(LATEST_SCHEMA_VERSION);
    const fresh = await data.journal.upsert({ mood: 5 });
    expect(fresh.mood).toBe(5);
  });

  it('leaves migration history in place', async () => {
    await harness.data.resetAllData();
    expect(await harness.data.migrationHistory()).toHaveLength(
      LATEST_SCHEMA_VERSION,
    );
  });
});

describe('cross-repository day keying', () => {
  let harness: TestDataLayer;

  beforeEach(async () => {
    harness = await createTestDataLayer({
      at: '2026-03-08T12:00:00Z',
      timeZone: 'America/New_York',
    });
  });

  afterEach(async () => {
    await harness.dispose();
  });

  it('every repository agrees on today across a DST transition', async () => {
    // 01:30 EST on the 23-hour day.
    harness.time.setNow('2026-03-08T06:30:00Z');

    const journal = await harness.data.journal.upsert({ mood: 3 });
    const attempts = await harness.data.blockAttempts.record();
    const score = await harness.data.focusScores.save({ score: 60 });
    const session = await harness.data.focusSessions.start({
      kind: 'soundwave',
    });

    expect(journal.localDate).toBe('2026-03-08');
    expect(attempts.localDate).toBe('2026-03-08');
    expect(score.localDate).toBe('2026-03-08');
    expect(session.localDate).toBe('2026-03-08');

    // And again after the clocks jump forward — same local day.
    harness.time.setNow('2026-03-08T08:30:00Z'); // 04:30 EDT
    const laterJournal = await harness.data.journal.upsert({ note: 'later' });
    const laterAttempts = await harness.data.blockAttempts.record();

    expect(laterJournal.localDate).toBe('2026-03-08');
    expect(laterAttempts.localDate).toBe('2026-03-08');
    expect(laterAttempts.attemptCount).toBe(2);
  });

  it('a travelling user produces no duplicate and no missing days', async () => {
    // Nine days of data while flying between zones every couple of days.
    const itinerary: [string, string][] = [
      ['2026-05-01T18:00:00Z', 'America/New_York'], // 14:00 EDT, May 1
      ['2026-05-02T18:00:00Z', 'America/New_York'],
      ['2026-05-03T18:00:00Z', 'Europe/London'], // 19:00 BST, May 3
      ['2026-05-04T18:00:00Z', 'Europe/London'],
      ['2026-05-05T18:00:00Z', 'Asia/Tokyo'], // 03:00 JST, May 6
      ['2026-05-06T18:00:00Z', 'Asia/Tokyo'],
      ['2026-05-07T18:00:00Z', 'Australia/Lord_Howe'],
      ['2026-05-08T18:00:00Z', 'Pacific/Kiritimati'],
      ['2026-05-09T18:00:00Z', 'America/Los_Angeles'], // 11:00 PDT, May 9
    ];

    const writtenDays: string[] = [];
    for (const [at, zone] of itinerary) {
      harness.time.setNow(at);
      harness.time.setTimeZone(zone);
      const entry = await harness.data.journal.upsert({ mood: 3 });
      await harness.data.blockAttempts.record();
      writtenDays.push(entry.localDate);
    }

    const rows = await harness.data.journal.getRange(
      '2026-04-25',
      '2026-05-15',
    );
    const storedDays = rows.map(r => r.localDate);

    // No duplicates: one row per distinct local day that was written to.
    expect(storedDays).toEqual([...new Set(writtenDays)].sort());
    expect(new Set(storedDays).size).toBe(storedDays.length);

    // Every stored day is a real, well-formed calendar date, and the stored
    // set is a subset of the contiguous calendar range (nothing invented).
    const calendar = new Set(enumerateLocalDates('2026-04-25', '2026-05-15'));
    for (const day of storedDays) {
      expect(calendar.has(day)).toBe(true);
    }

    // Attempts were tallied against the same day keys, never split.
    const attemptDays = (
      await harness.data.blockAttempts.getRange('2026-04-25', '2026-05-15')
    ).map(d => d.localDate);
    expect(attemptDays).toEqual(storedDays);

    // The totals reconcile: one attempt per itinerary stop, no losses.
    expect(
      await harness.data.blockAttempts.totalInRange('2026-04-25', '2026-05-15'),
    ).toBe(itinerary.length);
  });
});
