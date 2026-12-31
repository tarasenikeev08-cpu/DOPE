/**
 * PlaybackController — composes an AudioEngine with listening-time logging.
 *
 * SEPARATION: the engine knows nothing about focus sessions, and the session
 * logging knows nothing about audio libraries. This module is the only place
 * that joins them, and the only place that decides when a session starts or
 * ends. The playback service (lock-screen commands) deliberately does not log
 * either — it just moves the transport, and the resulting state change arrives
 * here like any other.
 *
 * LIFECYCLE: the controller is a module singleton, NOT owned by the screen.
 * Audio keeps playing when the app is backgrounded or the Soundwaves tab is
 * unmounted, so tying the session to a component's lifetime would truncate
 * real listening time.
 */
import type { DataLayer } from '../data';
import {
  type AudioEngine,
  type EngineTrack,
  type PlaybackStatus,
} from './audioEngine';
import { createSilentAudioEngine } from './silentAudioEngine';
import type { SoundwaveTrack } from './soundwaveLibrary';

export type PlaybackSnapshot = {
  status: PlaybackStatus;
  /** The selected track, even while paused. */
  trackId: string | null;
  /** The focus session currently being recorded, if any. */
  sessionId: string | null;
  /** How long the selected track has sounded, up to the last pause. */
  elapsedMs: number;
  /** When it last started, while it is playing. Add the time since to the above. */
  playingSinceMs: number | null;
  error: string | null;
};

/** How long the selected track has sounded, pauses left out. */
export function elapsedAt(snapshot: PlaybackSnapshot, nowMs: number): number {
  const { elapsedMs, playingSinceMs } = snapshot;
  return (
    elapsedMs +
    (playingSinceMs === null ? 0 : Math.max(0, nowMs - playingSinceMs))
  );
}

export interface PlaybackController {
  readonly engineName: string;
  getSnapshot(): PlaybackSnapshot;
  subscribe(listener: () => void): () => void;
  /** Idempotent. Also reconciles a session orphaned by a previous run. */
  prepare(): Promise<void>;
  playTrack(track: SoundwaveTrack): Promise<void>;
  /** Pause if playing, resume if a track is selected. */
  toggle(): Promise<void>;
  stop(): Promise<void>;
  /** Resolves once queued session writes have drained. For tests. */
  settled(): Promise<void>;
}

function toEngineTrack(track: SoundwaveTrack): EngineTrack {
  return {
    id: track.id,
    title: track.title,
    artist: 'DOPE',
    source: track.source,
    loop: track.loop,
  };
}

export function createPlaybackController(deps: {
  data: DataLayer;
  engine: AudioEngine;
}): PlaybackController {
  const { data, engine } = deps;

  let snapshot: PlaybackSnapshot = {
    status: engine.getStatus(),
    trackId: null,
    sessionId: null,
    elapsedMs: 0,
    playingSinceMs: null,
    error: null,
  };
  const listeners = new Set<() => void>();
  let preparing: Promise<void> | null = null;
  // Session writes are serialised: a fast play/pause/play must not race into
  // two open sessions, which the repository would reject outright.
  let queue: Promise<void> = Promise.resolve();

  function update(patch: Partial<PlaybackSnapshot>) {
    snapshot = { ...snapshot, ...patch };
    for (const listener of [...listeners]) {
      listener();
    }
  }

  function enqueue(task: () => Promise<void>): Promise<void> {
    queue = queue.then(task).catch((cause: unknown) => {
      update({ error: (cause as Error).message });
    });
    return queue;
  }

  /**
   * Brings the session record in line with the engine's CURRENT state. It
   * deliberately re-reads the engine rather than trusting the event that
   * triggered it, so a burst of transitions converges on the right end state.
   */
  async function syncSession(): Promise<void> {
    const isPlaying = engine.getStatus() === 'playing';

    if (isPlaying && snapshot.sessionId === null) {
      const session = await data.focusSessions.start({
        kind: 'soundwave',
        trackId: snapshot.trackId,
      });
      update({ sessionId: session.id });
      return;
    }

    if (!isPlaying && snapshot.sessionId !== null) {
      // Written first, announced second: the Focus Score is recomputed when
      // sessionId clears, and has to find the finished session when it looks.
      try {
        await data.focusSessions.end(snapshot.sessionId);
      } finally {
        update({ sessionId: null });
      }
    }
  }

  async function prepareOnce(): Promise<void> {
    await engine.prepare();

    const open = await data.focusSessions.getOpenSession();
    if (!open) {
      return;
    }

    if (engine.getStatus() === 'playing') {
      // Audio survived; adopt the session rather than starting a second.
      update({
        sessionId: open.id,
        trackId: open.trackId ?? null,
        elapsedMs: 0,
        playingSinceMs: open.startedAtMs,
      });
      return;
    }

    // Orphaned by a kill or crash: it has no end time, so it measures no
    // time at all. Discarding it is the honest option — ending it "now"
    // would bill the user for hours they may have spent asleep, and ending
    // it at its start would add a 0-minute session to their statistics.
    await data.focusSessions.delete(open.id);
  }

  engine.subscribe(status => {
    const now = data.nowMs();
    update({
      status,
      error: status === 'error' ? 'Playback failed' : null,
      elapsedMs:
        status === 'playing' ? snapshot.elapsedMs : elapsedAt(snapshot, now),
      playingSinceMs:
        status === 'playing' ? snapshot.playingSinceMs ?? now : null,
    });
    enqueue(syncSession);
  });

  return {
    engineName: engine.name,
    getSnapshot: () => snapshot,

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    prepare() {
      if (!preparing) {
        preparing = prepareOnce().catch((cause: unknown) => {
          // Not remembered: the next visit to the screen may try again.
          preparing = null;
          throw cause;
        });
      }
      return preparing;
    },

    async playTrack(track) {
      update({
        trackId: track.id,
        elapsedMs: 0,
        playingSinceMs: null,
        error: null,
      });
      await engine.load(toEngineTrack(track));
      await engine.play();
      // Straight from one playing track to another there may be no change of
      // status to hear about.
      if (
        engine.getStatus() === 'playing' &&
        snapshot.playingSinceMs === null
      ) {
        update({ playingSinceMs: data.nowMs() });
      }
      await queue;
    },

    async toggle() {
      if (engine.getStatus() === 'playing') {
        await engine.pause();
      } else if (snapshot.trackId !== null) {
        await engine.play();
      }
      await queue;
    },

    async stop() {
      await engine.stop();
      update({ trackId: null, elapsedMs: 0, playingSinceMs: null });
      await queue;
    },

    settled: () => queue,
  };
}

// ── Module singleton ────────────────────────────────────────────────────────

let singleton: Promise<PlaybackController> | null = null;

/**
 * The app-wide controller. Created once, with the real engine; falls back to a
 * silent engine if the native player cannot be set up, so a broken audio stack
 * leaves an inert player rather than an unusable screen.
 *
 * The PROMISE is what is remembered. The score watcher and the Soundwaves
 * screen both ask at launch, and remembering only the finished controller gave
 * each its own — so sessions recorded by one were invisible to the other.
 */
export function getPlaybackController(
  data: DataLayer,
): Promise<PlaybackController> {
  if (!singleton) {
    singleton = createController(data);
  }
  return singleton;
}

async function createController(data: DataLayer): Promise<PlaybackController> {
  let engine: AudioEngine;
  try {
    // Lazy: pulls in the native module, so it must not load under test.
    const { createTrackPlayerEngine } = await import('./trackPlayerEngine');
    engine = createTrackPlayerEngine();
  } catch {
    engine = createSilentAudioEngine();
  }
  return createPlaybackController({ data, engine });
}

/** Test seam: installs a controller, or clears the singleton. */
export function setPlaybackControllerForTesting(
  controller: PlaybackController | null,
): void {
  singleton = controller ? Promise.resolve(controller) : null;
}
