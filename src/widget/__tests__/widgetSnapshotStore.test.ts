/**
 * The snapshot writer, against real SQLite and a stand-in native module.
 *
 * The behaviour that matters most is the absent-bridge one: the Xcode setup is
 * manual, so "no widget target in this build" is a state the app ships in and
 * must be completely silent about.
 */
import { NativeModules } from 'react-native';
import {
  createTestDataLayer,
  type TestDataLayer,
} from '../../data/testing/createTestDataLayer';
import { EVERY_DAY } from '../../data/models';
import {
  clearWidgetSnapshot,
  isWidgetSupported,
  publishWidgetSnapshot,
  readWidgetSnapshotInputs,
} from '../widgetSnapshotStore';
import { settlingRange } from '../../scoring/settling';
import { WIDGET_SNAPSHOT_VERSION } from '../widgetSnapshot';

type Modules = Record<string, unknown>;

/** Installs a fake bridge and returns what was written to it. */
function installBridge(options: { failing?: boolean } = {}) {
  const written: string[] = [];
  let cleared = 0;
  (NativeModules as Modules).WidgetSnapshotBridge = {
    write: (json: string) => {
      if (options.failing) {
        return Promise.reject(new Error('app group unavailable'));
      }
      written.push(json);
      return Promise.resolve(true);
    },
    clear: () => {
      if (options.failing) {
        return Promise.reject(new Error('app group unavailable'));
      }
      cleared += 1;
      return Promise.resolve(true);
    },
  };
  return {
    written,
    cleared: () => cleared,
    parsed: () => written.map(json => JSON.parse(json)),
  };
}

function removeBridge() {
  delete (NativeModules as Modules).WidgetSnapshotBridge;
}

describe('the widget snapshot writer', () => {
  let harness: TestDataLayer;

  beforeEach(async () => {
    harness = await createTestDataLayer({ at: new Date() });
    removeBridge();
  });

  afterEach(async () => {
    removeBridge();
    await harness.dispose();
  });

  describe('with no native bridge in the build', () => {
    it('reports the widget as unsupported', () => {
      expect(isWidgetSupported()).toBe(false);
    });

    it('publishes nothing, silently', async () => {
      await expect(publishWidgetSnapshot(harness.data)).resolves.toBeNull();
    });

    it('clears nothing, silently', async () => {
      await expect(clearWidgetSnapshot()).resolves.toBe(false);
    });

    it('is ignored when the module is present but incomplete', async () => {
      // A half-installed module must read as absent rather than throw on call.
      (NativeModules as Modules).WidgetSnapshotBridge = { write: () => {} };

      expect(isWidgetSupported()).toBe(false);
      await expect(publishWidgetSnapshot(harness.data)).resolves.toBeNull();
    });
  });

  describe('with a native bridge', () => {
    it('reports the widget as supported', () => {
      installBridge();
      expect(isWidgetSupported()).toBe(true);
    });

    it('writes a versioned payload', async () => {
      const bridge = installBridge();
      await harness.data.focusScores.save({ score: 81 });

      const snapshot = await publishWidgetSnapshot(harness.data);

      expect(bridge.written).toHaveLength(1);
      expect(bridge.parsed()[0]).toEqual(snapshot);
      expect(snapshot?.version).toBe(WIDGET_SNAPSHOT_VERSION);
      expect(snapshot?.score).toBe(81);
    });

    it('writes a first-run payload when nothing has been computed', async () => {
      const bridge = installBridge();

      const snapshot = await publishWidgetSnapshot(harness.data);

      expect(snapshot?.score).toBeNull();
      expect(snapshot?.routine).toBeNull();
      expect(snapshot?.nudges[0].line).toBe('Set up your routine to begin.');
      expect(bridge.written).toHaveLength(1);
    });

    it('swallows a failing write rather than breaking the caller', async () => {
      installBridge({ failing: true });
      await expect(publishWidgetSnapshot(harness.data)).resolves.toBeNull();
    });

    it('clears the snapshot', async () => {
      const bridge = installBridge();
      await expect(clearWidgetSnapshot()).resolves.toBe(true);
      expect(bridge.cleared()).toBe(1);
    });

    it('reports a failing clear rather than throwing', async () => {
      installBridge({ failing: true });
      await expect(clearWidgetSnapshot()).resolves.toBe(false);
    });
  });

  describe('what it reads', () => {
    it('reports today’s routine progress against today’s blocks', async () => {
      const first = await harness.data.routine.saveBlock({
        label: 'No phone before 9',
        kind: 'no_phone',
        startMinute: 6 * 60,
        endMinute: 9 * 60,
        daysOfWeek: EVERY_DAY,
      });
      await harness.data.routine.saveBlock({
        label: 'Deep work',
        kind: 'focus',
        startMinute: 9 * 60,
        endMinute: 11 * 60,
        daysOfWeek: EVERY_DAY,
      });
      await harness.data.routine.setCompletion(first.id, 'done');

      const inputs = await readWidgetSnapshotInputs(harness.data);

      expect(inputs.blocks.map(({ label }) => label)).toEqual([
        'No phone before 9',
        'Deep work',
      ]);
      expect([...inputs.doneIds]).toEqual([first.id]);
      expect([...inputs.markedIds]).toEqual([first.id]);
      expect(inputs.hasRoutine).toBe(true);
    });

    it('names the day the score belongs to, not the day it was written', async () => {
      // A user who has not been active today still has a score from before.
      const today = harness.data.today();
      await harness.data.focusScores.save({ score: 72 });

      const inputs = await readWidgetSnapshotInputs(harness.data);
      expect(inputs.localDate).toBe(today);
      expect(inputs.writtenAtMs).toBeGreaterThan(0);
    });

    it('marks a hedged score as provisional', async () => {
      await harness.data.focusScores.save({
        score: 57,
        breakdown: { confidence: 0.143, warmUpFactor: 0.143, daysOfData: 1 },
      });

      const inputs = await readWidgetSnapshotInputs(harness.data);
      expect(inputs.isProvisional).toBe(true);
    });

    it('takes the range from the same warm-up arithmetic Home uses', async () => {
      const saved = await harness.data.focusScores.save({
        score: 53,
        breakdown: {
          rawValue: 80,
          warmUpFactor: 0.143,
          breadthFactor: 0.7,
          daysOfData: 1,
        },
      });

      const inputs = await readWidgetSnapshotInputs(harness.data);
      expect(inputs.range).toEqual(settlingRange(saved));
      expect(inputs.range).toEqual({ low: 53, high: 71 });
    });

    it('agrees with Home for someone with only one kind of input', async () => {
      // Confidence stays below 1 for good here, because breadth does. Judged
      // on that, the widget said "Settling" forever beside an app that said
      // HOLDING.
      await harness.data.focusScores.save({
        localDate: harness.data.today(),
        score: 58,
        breakdown: {
          rawValue: 80,
          warmUpFactor: 1,
          breadthFactor: 0.27,
          confidence: 0.27,
        },
      });
      const inputs = await readWidgetSnapshotInputs(harness.data);
      expect(inputs.isProvisional).toBe(false);
    });

    it('does not mark a settled score as provisional', async () => {
      await harness.data.focusScores.save({
        score: 81,
        breakdown: { confidence: 1, warmUpFactor: 1, daysOfData: 14 },
      });

      const inputs = await readWidgetSnapshotInputs(harness.data);
      expect(inputs.isProvisional).toBe(false);
    });

    it('treats a score with no confidence recorded as settled', async () => {
      await harness.data.focusScores.save({ score: 62 });

      const inputs = await readWidgetSnapshotInputs(harness.data);
      expect(inputs.isProvisional).toBe(false);
    });

    it('notices a check-in and focus time for today', async () => {
      await harness.data.journal.upsert({ focusRating: 4 });
      const started = Date.now() - 20 * 60_000;
      const session = await harness.data.focusSessions.start({
        kind: 'soundwave',
        startedAtMs: started,
      });
      await harness.data.focusSessions.end(session.id, {
        endedAtMs: started + 20 * 60_000,
      });

      const inputs = await readWidgetSnapshotInputs(harness.data);

      expect(inputs.hasJournalToday).toBe(true);
      expect(inputs.focusMinutesToday).toBe(20);
    });
  });
});
