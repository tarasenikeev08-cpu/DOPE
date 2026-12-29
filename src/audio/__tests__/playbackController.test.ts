/**
 * Playback controller: listening time is logged to the REAL focus-session
 * repository (node:sqlite), driven through a fake audio engine.
 *
 * This is the separation the design is built on — the engine has no idea
 * sessions exist, and these tests exercise the logging without any native
 * audio module.
 */
import {
  createTestDataLayer,
  type TestDataLayer,
} from '../../data/testing/createTestDataLayer';
import { toLocalDate } from '../../data/time/localDay';
import {
  LOOP_GAP_MS,
  createLoopGapFilter,
  createStatusBroadcaster,
} from '../audioEngine';
import {
  createPlaybackController,
  getPlaybackController,
  setPlaybackControllerForTesting,
  type PlaybackController,
} from '../playbackController';
import {
  createSilentAudioEngine,
  type SilentAudioEngine,
} from '../silentAudioEngine';
import { SOUNDWAVE_LIBRARY } from '../soundwaveLibrary';

const MINUTE = 60_000;
const [first, second] = SOUNDWAVE_LIBRARY;

describe('PlaybackController', () => {
  let harness: TestDataLayer;
  let engine: SilentAudioEngine;
  let controller: PlaybackController;

  beforeEach(async () => {
    harness = await createTestDataLayer({ at: new Date() });
    engine = createSilentAudioEngine();
    controller = createPlaybackController({ data: harness.data, engine });
    await controller.prepare();
  });

  afterEach(async () => {
    await harness.dispose();
  });

  describe('session logging', () => {
    it('opens a focus session when playback starts', async () => {
      await controller.playTrack(first);

      const open = await harness.data.focusSessions.getOpenSession();
      expect(open).not.toBeNull();
      expect(open?.kind).toBe('soundwave');
      expect(open?.trackId).toBe(first.id);
      expect(open?.localDate).toBe(toLocalDate());
      expect(controller.getSnapshot().sessionId).toBe(open?.id);
    });

    it('closes the session with a real duration when paused', async () => {
      await controller.playTrack(first);
      const open = await harness.data.focusSessions.getOpenSession();

      harness.time.advanceMs(25 * MINUTE);
      await controller.toggle();
      await controller.settled();

      expect(await harness.data.focusSessions.getOpenSession()).toBeNull();
      const stored = await harness.data.focusSessions.getById(open!.id);
      expect(stored?.durationMs).toBe(25 * MINUTE);
      expect(controller.getSnapshot().sessionId).toBeNull();
    });

    it('has written the session before it says the session is over', async () => {
      // The Focus Score is recomputed on that signal. Signalled first, it read
      // the session as still open and left the time out.
      await controller.playTrack(first);
      const id = controller.getSnapshot().sessionId!;
      harness.time.advanceMs(10 * MINUTE);

      let seenAtSignal: Promise<unknown> | null = null;
      controller.subscribe(() => {
        if (controller.getSnapshot().sessionId === null && !seenAtSignal) {
          seenAtSignal = harness.data.focusSessions.getById(id);
        }
      });
      await controller.toggle();

      expect(await seenAtSignal).toMatchObject({ durationMs: 10 * MINUTE });
    });

    it('still closes the session if the clock was set back meanwhile', async () => {
      await controller.playTrack(first);
      harness.time.advanceMs(-60 * MINUTE);
      await controller.toggle();

      expect(await harness.data.focusSessions.getOpenSession()).toBeNull();
      await controller.toggle();
      expect(await harness.data.focusSessions.getOpenSession()).not.toBeNull();
    });

    it('records resuming as a separate session', async () => {
      await controller.playTrack(first);
      harness.time.advanceMs(10 * MINUTE);
      await controller.toggle(); // pause
      harness.time.advanceMs(5 * MINUTE); // not listening
      await controller.toggle(); // resume
      harness.time.advanceMs(10 * MINUTE);
      await controller.toggle(); // pause
      await controller.settled();

      const total = await harness.data.focusSessions.totalInRange(
        toLocalDate(),
        toLocalDate(),
      );
      // Only the two listening stretches count; the gap does not.
      expect(total.sessionCount).toBe(2);
      expect(total.totalMs).toBe(20 * MINUTE);
    });

    it('closes the old session and opens a new one when the track changes', async () => {
      await controller.playTrack(first);
      const firstSession = await harness.data.focusSessions.getOpenSession();

      harness.time.advanceMs(8 * MINUTE);
      await controller.playTrack(second);
      await controller.settled();

      const closed = await harness.data.focusSessions.getById(firstSession!.id);
      expect(closed?.trackId).toBe(first.id);
      expect(closed?.durationMs).toBe(8 * MINUTE);

      const open = await harness.data.focusSessions.getOpenSession();
      expect(open?.trackId).toBe(second.id);
      expect(open?.id).not.toBe(firstSession!.id);
    });

    it('closes the session on stop', async () => {
      await controller.playTrack(first);
      harness.time.advanceMs(3 * MINUTE);
      await controller.stop();
      await controller.settled();

      expect(await harness.data.focusSessions.getOpenSession()).toBeNull();
      expect(controller.getSnapshot().trackId).toBeNull();
    });

    it('closes the session if the engine errors', async () => {
      await controller.playTrack(first);
      harness.time.advanceMs(MINUTE);

      engine.simulateError();
      await controller.settled();

      expect(await harness.data.focusSessions.getOpenSession()).toBeNull();
      expect(controller.getSnapshot().status).toBe('error');
    });

    it('never opens two sessions at once under rapid toggling', async () => {
      // The repository rejects a second concurrent session outright, so this
      // would surface as an error rather than bad data.
      await controller.playTrack(first);
      await Promise.all([
        controller.toggle(),
        controller.toggle(),
        controller.toggle(),
      ]);
      await controller.settled();

      expect(controller.getSnapshot().error).toBeNull();
      const all = await harness.data.focusSessions.listByDate(toLocalDate());
      expect(all.filter(s => s.endedAtMs === null).length).toBeLessThanOrEqual(
        1,
      );
    });

    it('does not log anything merely by selecting nothing', async () => {
      await controller.toggle(); // nothing selected
      await controller.settled();
      expect(
        await harness.data.focusSessions.listByDate(toLocalDate()),
      ).toHaveLength(0);
    });
  });

  describe('reconciling a session orphaned by a previous run', () => {
    it('discards it rather than inventing a duration', async () => {
      // Simulate the app being killed mid-playback.
      const orphan = await harness.data.focusSessions.start({
        kind: 'soundwave',
        trackId: first.id,
      });
      harness.time.advanceMs(8 * 60 * MINUTE); // hours later

      const freshEngine = createSilentAudioEngine();
      const fresh = createPlaybackController({
        data: harness.data,
        engine: freshEngine,
      });
      await fresh.prepare();

      // Gone, not closed with eight invented hours and not left blocking.
      expect(await harness.data.focusSessions.getById(orphan.id)).toBeNull();
      expect(await harness.data.focusSessions.getOpenSession()).toBeNull();

      // And a new session can start cleanly.
      await fresh.playTrack(first);
      expect(await harness.data.focusSessions.getOpenSession()).not.toBeNull();
    });

    it('adopts the session if audio is genuinely still playing', async () => {
      const live = await harness.data.focusSessions.start({
        kind: 'soundwave',
        trackId: first.id,
      });

      const playingEngine = createSilentAudioEngine();
      await playingEngine.load({
        id: first.id,
        title: first.title,
        artist: 'DOPE',
        source: first.source,
        loop: true,
      });
      await playingEngine.play();

      const adopting = createPlaybackController({
        data: harness.data,
        engine: playingEngine,
      });
      await adopting.prepare();
      await adopting.settled();

      expect(adopting.getSnapshot().sessionId).toBe(live.id);
      // Adopted, not duplicated.
      expect(
        (await harness.data.focusSessions.listByDate(toLocalDate())).length,
      ).toBe(1);
    });
  });

  describe('snapshot', () => {
    it('reports the selected track and status to the UI', async () => {
      expect(controller.getSnapshot()).toMatchObject({
        status: 'idle',
        trackId: null,
      });

      await controller.playTrack(first);
      expect(controller.getSnapshot()).toMatchObject({
        status: 'playing',
        trackId: first.id,
      });

      await controller.toggle();
      expect(controller.getSnapshot()).toMatchObject({
        status: 'paused',
        trackId: first.id,
      });
    });

    it('notifies subscribers of changes', async () => {
      const seen: string[] = [];
      const unsubscribe = controller.subscribe(() => {
        seen.push(controller.getSnapshot().status);
      });

      await controller.playTrack(first);
      await controller.toggle();
      unsubscribe();
      const countAtUnsubscribe = seen.length;
      await controller.toggle();

      expect(seen).toContain('playing');
      expect(seen).toContain('paused');
      expect(seen).toHaveLength(countAtUnsubscribe);
    });

    it('hands the engine a loopable track, and nothing about sessions', async () => {
      await controller.playTrack(first);
      expect(engine.loaded).toHaveLength(1);
      expect(engine.loaded[0]).toEqual({
        id: first.id,
        title: first.title,
        artist: 'DOPE',
        source: first.source,
        loop: true,
      });
    });
  });
});

describe('preparing', () => {
  it('can be tried again after a failure', async () => {
    const { data, dispose } = await createTestDataLayer({ at: new Date() });
    const engine = createSilentAudioEngine();
    const prepare = jest
      .spyOn(engine, 'prepare')
      .mockRejectedValueOnce(new Error('no audio yet'));
    const controller = createPlaybackController({ data, engine });

    await expect(controller.prepare()).rejects.toThrow('no audio yet');
    await expect(controller.prepare()).resolves.toBeUndefined();
    await controller.prepare();
    expect(prepare).toHaveBeenCalledTimes(2);
    await dispose();
  });
});

describe('getPlaybackController', () => {
  it('gives everyone the same controller, however early they ask', async () => {
    const { data, dispose } = await createTestDataLayer({ at: new Date() });
    setPlaybackControllerForTesting(null);
    const [watcher, screen] = await Promise.all([
      getPlaybackController(data),
      getPlaybackController(data),
    ]);
    expect(watcher).toBe(screen);
    setPlaybackControllerForTesting(null);
    await dispose();
  });
});

describe('the gap between passes of a looping track', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  function filtered() {
    const status = createStatusBroadcaster('playing');
    const seen: string[] = [];
    status.subscribe(next => seen.push(next));
    return { filter: createLoopGapFilter(status), seen };
  }

  it('is not reported as a pause', () => {
    const { filter, seen } = filtered();
    filter.report('paused');
    jest.advanceTimersByTime(40);
    filter.report('playing');
    jest.advanceTimersByTime(LOOP_GAP_MS * 2);
    expect(seen).toEqual([]);
  });

  it('is reported when playback does not come back', () => {
    const { filter, seen } = filtered();
    filter.report('paused');
    jest.advanceTimersByTime(LOOP_GAP_MS);
    expect(seen).toEqual(['paused']);
  });

  it('does not delay a pause the user asked for', () => {
    const { filter, seen } = filtered();
    filter.force('paused');
    filter.report('paused');
    expect(seen).toEqual(['paused']);
  });
});
