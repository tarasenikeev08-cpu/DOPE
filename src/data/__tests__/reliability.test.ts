/**
 * Failures that only show up when things overlap, or on the disk itself.
 */
import { createDataLayer } from '../index';
import { createNodeSqliteDriver } from '../testing/nodeSqliteDriver';
import { createTestDataLayer } from '../testing/createTestDataLayer';
import { mutableTimeContext } from '../time/clock';

// Node's own types are not installed: the app has no use for them.
declare const require: (name: string) => any;
const { existsSync, mkdtempSync, readFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

describe('writes that overlap', () => {
  it('all land, instead of one failing inside another’s transaction', async () => {
    const { data, dispose } = await createTestDataLayer();
    await Promise.all([
      data.journal.upsert({ mood: 7 }),
      data.settings.update({ hapticsEnabled: false }),
      data.focusSessions.start({ kind: 'soundwave' }),
      data.journal.upsert({ focusRating: 4 }),
    ]);

    expect(await data.journal.getToday()).toMatchObject({
      mood: 7,
      focusRating: 4,
    });
    expect(await data.focusSessions.getOpenSession()).not.toBeNull();
    await dispose();
  });

  it('are not blocked by an earlier one that failed', async () => {
    const { data, driver, dispose } = await createTestDataLayer();
    const failing = driver.transaction(async tx => {
      await tx.execute(
        "INSERT INTO settings (key, value, updated_at_ms) VALUES ('half', '1', 1)",
      );
      throw new Error('stop');
    });
    const next = data.journal.upsert({ mood: 3 });
    await expect(failing).rejects.toThrow();
    await expect(next).resolves.toMatchObject({ mood: 3 });
    await dispose();
  });
});

describe('deleting everything', () => {
  it('leaves no readable trace of a note in the database file', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'dope-'));
    const location = join(folder, 'dope.db');
    const secret = 'argued-with-sam-again';
    try {
      const driver = createNodeSqliteDriver({ location });
      const data = await createDataLayer({
        driver,
        time: mutableTimeContext('2026-06-15T12:00:00Z', 'UTC'),
      });
      await data.journal.upsert({ note: secret });
      // Guards the test itself: if the text were never on disk in the clear,
      // not finding it afterwards would prove nothing.
      expect(readFileSync(location).includes(secret)).toBe(true);

      await data.resetAllData();

      for (const file of [location, `${location}-wal`, `${location}-journal`]) {
        if (existsSync(file)) {
          expect(readFileSync(file).includes(secret)).toBe(false);
        }
      }
      await driver.close();
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});

describe('a one-day practice', () => {
  it('finishes when its day is over, so it stops holding the next one back', async () => {
    const { data, time, dispose } = await createTestDataLayer({
      at: '2026-06-15T12:00:00Z',
      timeZone: 'UTC',
    });
    const adoption = await data.activities.adopt({
      activityId: 'one-day',
      tier: 'one_day',
      startedOn: '2026-06-15',
    });

    await data.activities.closeFinishedAdoptions();
    const status = async () =>
      (await data.activities.listAdoptions()).find(a => a.id === adoption.id)
        ?.status;
    expect(await status()).toBe('active');

    time.setNow('2026-06-16T08:00:00Z');
    await data.activities.closeFinishedAdoptions();
    expect(await status()).toBe('completed');
    await dispose();
  });
});

describe('a clock that was set ahead and put right', () => {
  it('does not leave a day that has not happened as the latest score', async () => {
    const { data, dispose } = await createTestDataLayer({
      at: new Date('2026-06-15T12:00:00Z'),
    });
    await data.focusScores.save({ localDate: '2026-06-15', score: 61 });
    await data.focusScores.save({ localDate: '2026-07-01', score: 12 });
    expect((await data.focusScores.getLatest())?.score).toBe(61);
    await dispose();
  });
});
