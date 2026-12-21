/**
 * The three gates and the throttle.
 *
 * Haptics cannot be observed in Jest or in the simulator, so what is tested
 * here is the decision — whether a tick is asked for — against a fake native
 * module. Whether the Taptic Engine then produces anything is iOS's call and
 * a real device's business; see ios/DOPE/SLIDER_FEEL_SETUP.md.
 */
import { NativeModules, Platform } from 'react-native';

const nativeCalls: string[] = [];

const fakeBridge = {
  prepare: () => nativeCalls.push('prepare'),
  selectionChanged: () => nativeCalls.push('selectionChanged'),
  release: () => nativeCalls.push('release'),
};

function loadHaptics() {
  let api: typeof import('../haptics');
  jest.isolateModules(() => {
    api = require('../haptics');
  });
  return api!;
}

describe('selection haptics', () => {
  beforeEach(() => {
    nativeCalls.length = 0;
    (NativeModules as Record<string, unknown>).HapticsBridge = fakeBridge;
    Platform.OS = 'ios';
  });

  afterEach(() => {
    delete (NativeModules as Record<string, unknown>).HapticsBridge;
  });

  describe('availability', () => {
    it('is supported when the bridge is present on iOS', () => {
      expect(loadHaptics().isHapticsSupported()).toBe(true);
    });

    it('is absent when the Xcode target has not been wired up yet', () => {
      // The setup is manual. "Not added to the target" is a state this has to
      // live in, not crash in.
      delete (NativeModules as Record<string, unknown>).HapticsBridge;
      const api = loadHaptics();
      expect(api.isHapticsSupported()).toBe(false);

      api.__setReduceMotionForTest(false);
      const ticker = api.createSelectionTicker();
      ticker.begin();
      expect(ticker.tick()).toBe(false);
      ticker.end();
      expect(nativeCalls).toEqual([]);
    });

    it('is absent on Android, which has no selection generator', () => {
      Platform.OS = 'android';
      const api = loadHaptics();
      expect(api.isHapticsSupported()).toBe(false);
    });

    it('ignores a half-built bridge rather than calling into it', () => {
      (NativeModules as Record<string, unknown>).HapticsBridge = {
        selectionChanged: () => {},
      };
      expect(loadHaptics().isHapticsSupported()).toBe(false);
    });
  });

  describe('one tick per crossing', () => {
    it('ticks on a crossing, and warms the engine when the gesture starts', () => {
      const api = loadHaptics();
      api.__setReduceMotionForTest(false);
      let clock = 1000;
      const ticker = api.createSelectionTicker(() => clock);

      ticker.begin();
      expect(nativeCalls).toEqual(['prepare']);

      expect(ticker.tick()).toBe(true);
      expect(nativeCalls).toEqual(['prepare', 'selectionChanged']);
    });

    it('lets the engine spin down at the end of the gesture', () => {
      const api = loadHaptics();
      api.__setReduceMotionForTest(false);
      const ticker = api.createSelectionTicker();
      ticker.begin();
      ticker.end();
      expect(nativeCalls).toEqual(['prepare', 'release']);
    });

    it('ticks every crossing of an ordinary drag', () => {
      const api = loadHaptics();
      api.__setReduceMotionForTest(false);
      let clock = 0;
      const ticker = api.createSelectionTicker(() => clock);
      ticker.begin();

      // Nine crossings at 120ms apart — a slow, deliberate drag.
      const ticked = [];
      for (let i = 0; i < 9; i += 1) {
        clock += 120;
        ticked.push(ticker.tick());
      }
      expect(ticked).toEqual(Array(9).fill(true));
    });
  });

  describe('the throttle', () => {
    it('drops a second tick inside the minimum interval', () => {
      const api = loadHaptics();
      api.__setReduceMotionForTest(false);
      let clock = 0;
      const ticker = api.createSelectionTicker(() => clock);
      ticker.begin();

      expect(ticker.tick()).toBe(true);
      clock += api.MIN_TICK_INTERVAL_MS - 1;
      expect(ticker.tick()).toBe(false);
      clock += 1;
      expect(ticker.tick()).toBe(true);
    });

    it('turns a fast flick into a few ticks instead of a buzz', () => {
      // Nine steps crossed in 90ms — a flick across the whole track. Without
      // the throttle that is nine overlapping ticks, which reads as a smear.
      const api = loadHaptics();
      api.__setReduceMotionForTest(false);
      let clock = 0;
      const ticker = api.createSelectionTicker(() => clock);
      ticker.begin();

      let fired = 0;
      for (let i = 0; i < 9; i += 1) {
        clock += 10;
        if (ticker.tick()) {
          fired += 1;
        }
      }
      expect(fired).toBeGreaterThan(0);
      expect(fired).toBeLessThan(9);
    });

    it('never fires more often than one per crossing', () => {
      // The upper bound the brief asks for: the ticker cannot invent a tick,
      // only decline one. Every call that returned true is a crossing.
      const api = loadHaptics();
      api.__setReduceMotionForTest(false);
      let clock = 0;
      const ticker = api.createSelectionTicker(() => clock);
      ticker.begin();

      let crossings = 0;
      for (let i = 0; i < 50; i += 1) {
        clock += 100;
        crossings += 1;
        ticker.tick();
      }
      const ticks = nativeCalls.filter(c => c === 'selectionChanged').length;
      expect(ticks).toBeLessThanOrEqual(crossings);
    });

    it('gives each gesture its own first tick', () => {
      // Two sliders in a row, or one slider grabbed twice quickly, must not
      // swallow the opening tick because of the previous gesture's timing.
      const api = loadHaptics();
      api.__setReduceMotionForTest(false);
      let clock = 0;
      const ticker = api.createSelectionTicker(() => clock);

      ticker.begin();
      expect(ticker.tick()).toBe(true);
      ticker.end();

      clock += 5; // well inside the throttle window
      ticker.begin();
      expect(ticker.tick()).toBe(true);
    });

    it('keeps separate throttles per slider', () => {
      // Mood, Focus and Urges each hold their own ticker.
      const api = loadHaptics();
      api.__setReduceMotionForTest(false);
      let clock = 0;
      const mood = api.createSelectionTicker(() => clock);
      const focus = api.createSelectionTicker(() => clock);

      mood.begin();
      focus.begin();
      expect(mood.tick()).toBe(true);
      expect(focus.tick()).toBe(true);
    });
  });

  describe('reduce motion', () => {
    it('fires nothing at all when it is on', () => {
      const api = loadHaptics();
      api.__setReduceMotionForTest(true);
      let clock = 0;
      const ticker = api.createSelectionTicker(() => clock);

      ticker.begin();
      for (let i = 0; i < 5; i += 1) {
        clock += 200;
        expect(ticker.tick()).toBe(false);
      }
      // Not even the engine warm-up: nothing was going to use it.
      expect(nativeCalls.filter(c => c !== 'release')).toEqual([]);
    });

    it('stays silent until the first read of the setting lands', () => {
      // "Not read yet" blocks a tick exactly as "reducing" does. Ticking at
      // someone who has Reduce Motion on is worse than a quiet millisecond at
      // launch, so unknown counts as reducing.
      const api = loadHaptics();
      api.__resetHapticsForTest();
      const ticker = api.createSelectionTicker();
      ticker.begin();
      expect(ticker.tick()).toBe(false);
      expect(nativeCalls).toEqual([]);
    });

    it('falls silent if the setting cannot be read', async () => {
      const api = loadHaptics();
      api.__resetHapticsForTest();
      const accessibility = require('react-native').AccessibilityInfo;
      const spy = jest
        .spyOn(accessibility, 'isReduceMotionEnabled')
        .mockRejectedValue(new Error('unavailable'));

      api.startWatchingReduceMotion();
      await Promise.resolve();
      await Promise.resolve();

      const ticker = api.createSelectionTicker();
      ticker.begin();
      expect(ticker.tick()).toBe(false);
      spy.mockRestore();
    });

    it('follows the setting when iOS says it changed', async () => {
      const api = loadHaptics();
      api.__resetHapticsForTest();
      const accessibility = require('react-native').AccessibilityInfo;
      const listeners: ((enabled: boolean) => void)[] = [];
      const readSpy = jest
        .spyOn(accessibility, 'isReduceMotionEnabled')
        .mockResolvedValue(false);
      const listenSpy = jest
        .spyOn(accessibility, 'addEventListener')
        .mockImplementation(((event: string, handler: never) => {
          if (event === 'reduceMotionChanged') {
            listeners.push(handler);
          }
          return { remove: () => {} };
        }) as never);

      api.startWatchingReduceMotion();
      await Promise.resolve();

      let clock = 0;
      const ticker = api.createSelectionTicker(() => clock);
      ticker.begin();
      expect(ticker.tick()).toBe(true);

      // The user turns Reduce Motion on mid-session.
      listeners.forEach(handler => handler(true));
      clock += 500;
      expect(ticker.tick()).toBe(false);

      // And off again.
      listeners.forEach(handler => handler(false));
      clock += 500;
      expect(ticker.tick()).toBe(true);

      readSpy.mockRestore();
      listenSpy.mockRestore();
    });

    it('only starts watching once, however often it is called', async () => {
      const api = loadHaptics();
      api.__resetHapticsForTest();
      const accessibility = require('react-native').AccessibilityInfo;
      const spy = jest
        .spyOn(accessibility, 'isReduceMotionEnabled')
        .mockResolvedValue(false);

      api.startWatchingReduceMotion();
      api.startWatchingReduceMotion();
      api.startWatchingReduceMotion();
      expect(spy).toHaveBeenCalledTimes(1);
      spy.mockRestore();
    });
  });
});
