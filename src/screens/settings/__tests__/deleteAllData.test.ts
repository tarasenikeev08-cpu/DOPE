/**
 * "Delete my data" against real SQLite.
 *
 * Two things are being proved, because either one alone would let a bug
 * through:
 *
 *  1. Every table is genuinely empty afterwards — not flagged, not filtered,
 *     not soft-deleted. The assertion walks `countRecordsByTable()` so a table
 *     added later shows up here automatically instead of being silently
 *     skipped by a hand-written list.
 *  2. The app re-initialises cleanly. An erase that left the schema broken, or
 *     left the onboarding flag set, or left a repository unable to write,
 *     would pass test 1 and still ship a dead app.
 */
import { NativeModules } from 'react-native';
import { LATEST_SCHEMA_VERSION } from '../../../data/migrations';
import { DEFAULT_SETTINGS } from '../../../data/models';
import {
  createTestDataLayer,
  type TestDataLayer,
} from '../../../data/testing/createTestDataLayer';
import { createDataLayer } from '../../../data/index';
import { addLocalDays, toLocalDate } from '../../../data/time/localDay';
import {
  createPlaybackController,
  setPlaybackControllerForTesting,
} from '../../../audio/playbackController';
import { createSilentAudioEngine } from '../../../audio/silentAudioEngine';
import { SOUNDWAVE_LIBRARY } from '../../../audio/soundwaveLibrary';
import { deleteAllData } from '../deleteAllData';

describe('deleteAllData', () => {
  let harness: TestDataLayer;

  /** Writes at least one row into every table the user owns. */
  async function seedEverything() {
    const { data } = harness;
    const today = toLocalDate();

    await data.journal.upsert({
      mood: 4,
      focusRating: 3,
      urgeIntensity: 2,
      triggers: ['boredom', 'notifications'],
      note: 'Something worth keeping until it is deliberately erased.',
    });

    const block = await data.routine.saveBlock({
      label: 'No phone before 9',
      kind: 'no_phone',
      startMinute: 6 * 60,
      endMinute: 9 * 60,
    });
    await data.routine.setCompletion(block.id, 'done');

    const session = await data.focusSessions.start({ kind: 'soundwave' });
    await data.focusSessions.end(session.id);

    await data.blockAttempts.record({ count: 3 });
    await data.focusScores.save({ score: 71 });

    // Activities: an adoption, a logged day and a dismissal, so all three of
    // the v1.1 tables are covered by the "every table empty" assertion.
    const adoption = await data.activities.adopt({
      activityId: 'three_days_water_only',
      tier: 'multi_day',
      endsOn: addLocalDays(today, 2),
    });
    await data.activities.logDay(adoption.id, 'kept');
    await data.activities.dismiss('fifty_push_ups');

    await data.settings.completeOnboarding();
    await data.settings.update({
      resetFocusAreas: ['social'],
      blockerIntent: ['social'],
      soundwaveVolume: 0.5,
    });

    return { today, blockId: block.id };
  }

  beforeEach(async () => {
    harness = await createTestDataLayer();
  });

  afterEach(async () => {
    setPlaybackControllerForTesting(null);
    await harness.dispose();
  });

  it('leaves every table empty', async () => {
    await seedEverything();

    const before = await harness.data.countRecordsByTable();
    // Guards the guard: if the seed stopped covering a table, the "empty
    // afterwards" assertion below would pass for the wrong reason. Comparing
    // whole objects means a failure names the tables rather than just a count.
    expect(Object.entries(before).filter(([, count]) => count === 0)).toEqual(
      [],
    );

    await deleteAllData(harness.data);

    expect(await harness.data.countRecordsByTable()).toEqual(
      Object.fromEntries(Object.keys(before).map(table => [table, 0])),
    );
    expect(await harness.data.countAllRecords()).toBe(0);
  });

  it('erases through the repositories, not just at the table level', async () => {
    const { today, blockId } = await seedEverything();
    const { data } = harness;

    await deleteAllData(data);

    expect(await data.journal.getToday()).toBeNull();
    expect(await data.journal.getRecent()).toEqual([]);
    expect(await data.routine.listBlocks({ includeDisabled: true })).toEqual(
      [],
    );
    expect(await data.routine.getBlock(blockId)).toBeNull();
    expect(await data.routine.getCompletions(today)).toEqual([]);
    expect(await data.focusSessions.listByDate(today)).toEqual([]);
    expect(await data.focusSessions.getOpenSession()).toBeNull();
    expect(await data.blockAttempts.getToday()).toBeNull();
    expect(await data.focusScores.getLatest()).toBeNull();
  });

  it('is not a soft flag: the rows are gone from the database itself', async () => {
    await seedEverything();
    await deleteAllData(harness.data);

    // Straight at the driver, bypassing every repository filter, so a
    // "WHERE deleted_at IS NULL"-style fake would be caught here.
    const tables = [
      'journal_entries',
      'routine_blocks',
      'routine_completions',
      'focus_sessions',
      'block_attempts',
      'focus_scores',
      'settings',
    ];
    const survivors: Record<string, unknown[]> = {};
    for (const table of tables) {
      const { rows } = await harness.driver.execute(`SELECT * FROM ${table}`);
      if (rows.length > 0) {
        survivors[table] = rows;
      }
    }
    expect(survivors).toEqual({});
  });

  it('returns the app to a clean first-run state without a restart', async () => {
    await seedEverything();
    expect(await harness.data.settings.isOnboardingCompleted()).toBe(true);

    await deleteAllData(harness.data);

    // Onboarding shows again, and every preference is back to its default.
    expect(await harness.data.settings.isOnboardingCompleted()).toBe(false);
    expect(await harness.data.settings.getAll()).toEqual(DEFAULT_SETTINGS);
  });

  it('keeps the schema, so the live data layer still writes', async () => {
    await seedEverything();
    await deleteAllData(harness.data);

    // The erase deletes rows, not tables: the same in-process data layer must
    // stay usable, since the app does not relaunch.
    expect(await harness.data.schemaVersion()).toBe(LATEST_SCHEMA_VERSION);
    expect((await harness.data.migrationHistory()).length).toBeGreaterThan(0);

    const entry = await harness.data.journal.upsert({ mood: 5 });
    expect(entry.mood).toBe(5);
    expect(await harness.data.countAllRecords()).toBe(1);
  });

  it('re-initialises cleanly on the next launch', async () => {
    await seedEverything();
    await deleteAllData(harness.data);

    // Same database file, fresh data layer — what a relaunch would do. The
    // migration runner must find nothing to do and report no error.
    const relaunched = await createDataLayer({
      driver: harness.driver,
      time: harness.time,
    });
    expect(relaunched.migration.applied).toEqual([]);
    expect(await relaunched.schemaVersion()).toBe(LATEST_SCHEMA_VERSION);
    expect(await relaunched.countAllRecords()).toBe(0);
    expect(await relaunched.settings.isOnboardingCompleted()).toBe(false);
  });

  it('stops audio before erasing, so playback cannot outlive its session row', async () => {
    const engine = createSilentAudioEngine();
    const controller = createPlaybackController({
      data: harness.data,
      engine,
    });
    setPlaybackControllerForTesting(controller);

    await controller.prepare();
    await controller.playTrack(SOUNDWAVE_LIBRARY[0]);
    await controller.settled();
    expect(controller.getSnapshot().status).toBe('playing');
    expect(await harness.data.focusSessions.getOpenSession()).not.toBeNull();

    await deleteAllData(harness.data);

    expect(controller.getSnapshot().status).toBe('idle');
    expect(controller.getSnapshot().sessionId).toBeNull();
    expect(await harness.data.countAllRecords()).toBe(0);
  });

  it('clears the widget snapshot, which lives outside the database', async () => {
    // "Not a soft flag" has to include the copy of the score sitting in the
    // shared App Group container, or the old number stays on the home screen.
    let cleared = 0;
    (NativeModules as Record<string, unknown>).WidgetSnapshotBridge = {
      write: () => Promise.resolve(true),
      clear: () => {
        cleared += 1;
        return Promise.resolve(true);
      },
    };

    await seedEverything();
    await deleteAllData(harness.data);

    expect(cleared).toBe(1);
    expect(await harness.data.countAllRecords()).toBe(0);
    delete (NativeModules as Record<string, unknown>).WidgetSnapshotBridge;
  });

  it('waits for a score recompute in progress, then clears the widget last', async () => {
    // Stopping the audio starts a recompute. Wiping under it let it write a
    // score, and publish it to the widget, after everything was "erased".
    const steps: string[] = [];
    (NativeModules as Record<string, unknown>).WidgetSnapshotBridge = {
      write: () => Promise.resolve(true),
      clear: () => {
        steps.push('widget cleared');
        return Promise.resolve(true);
      },
    };
    await seedEverything();

    await deleteAllData(harness.data, async () => {
      expect(await harness.data.countAllRecords()).toBeGreaterThan(0);
      await harness.data.focusScores.save({
        localDate: harness.data.today(),
        score: 77,
      });
      steps.push('recompute finished');
    });

    expect(steps).toEqual(['recompute finished', 'widget cleared']);
    expect(await harness.data.countAllRecords()).toBe(0);
    delete (NativeModules as Record<string, unknown>).WidgetSnapshotBridge;
  });

  it('erases even when the widget bridge is absent or fails', async () => {
    (NativeModules as Record<string, unknown>).WidgetSnapshotBridge = {
      write: () => Promise.resolve(true),
      clear: () => Promise.reject(new Error('no app group')),
    };

    await seedEverything();
    await expect(deleteAllData(harness.data)).resolves.toBeUndefined();

    expect(await harness.data.countAllRecords()).toBe(0);
    delete (NativeModules as Record<string, unknown>).WidgetSnapshotBridge;
  });

  it('erases an empty install without complaint', async () => {
    await expect(deleteAllData(harness.data)).resolves.toBeUndefined();
    expect(await harness.data.countAllRecords()).toBe(0);
  });
});
