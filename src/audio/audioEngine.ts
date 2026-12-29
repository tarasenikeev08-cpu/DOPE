/**
 * AudioEngine — the boundary between DOPE and whatever plays the audio.
 *
 * The screen and the session logging both talk to this interface, never to a
 * library directly. Two consequences worth the indirection:
 *  - swapping the audio library touches one adapter file, not the player or the
 *    logging;
 *  - the whole player, including the listening-time logging, is testable in
 *    Node against a fake engine, with no native module involved.
 *
 * This file imports nothing native on purpose.
 */

/**
 * Where the audio comes from: a Metro asset handle from `require()`, an
 * absolute file path, or a remote URL.
 */
export type AudioSource = number | string | { uri: string };

export type PlaybackStatus =
  | 'idle'
  | 'loading'
  | 'playing'
  | 'paused'
  | 'error';

export type EngineTrack = {
  id: string;
  title: string;
  artist: string;
  source: AudioSource;
  /** Focus tones are continuous, so they repeat rather than ending. */
  loop: boolean;
};

export interface AudioEngine {
  /** Identifies the implementation in diagnostics. */
  readonly name: string;
  /** Idempotent: safe to call on every screen mount. */
  prepare(): Promise<void>;
  load(track: EngineTrack): Promise<void>;
  play(): Promise<void>;
  pause(): Promise<void>;
  /** Stops and unloads, returning the engine to `idle`. */
  stop(): Promise<void>;
  getStatus(): PlaybackStatus;
  /** Returns an unsubscribe function. */
  subscribe(listener: (status: PlaybackStatus) => void): () => void;
}

/** Shared listener bookkeeping, so each adapter does not reimplement it. */
export function createStatusBroadcaster(initial: PlaybackStatus = 'idle') {
  let status = initial;
  const listeners = new Set<(next: PlaybackStatus) => void>();

  return {
    get: () => status,
    set(next: PlaybackStatus) {
      if (next === status) {
        return;
      }
      status = next;
      for (const listener of [...listeners]) {
        listener(status);
      }
    },
    subscribe(listener: (next: PlaybackStatus) => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** Longer than the gap a looping track leaves; shorter than anyone notices. */
export const LOOP_GAP_MS = 300;

/**
 * Hides the gap between one pass of a looping track and the next.
 *
 * The iOS player pauses for a few hundredths of a second each time a track
 * repeats. Taken literally, that would end the listening session and start a
 * new one on every loop. So a pause nobody asked for is held back briefly and
 * dropped if playback resumes.
 */
export function createLoopGapFilter(status: {
  get(): PlaybackStatus;
  set(next: PlaybackStatus): void;
}) {
  let pending: ReturnType<typeof setTimeout> | null = null;

  const cancel = () => {
    if (pending !== null) {
      clearTimeout(pending);
      pending = null;
    }
  };

  return {
    /** What the player reports on its own. */
    report(next: PlaybackStatus) {
      cancel();
      const mayBeLoop = next === 'paused' || next === 'loading';
      if (status.get() === 'playing' && mayBeLoop) {
        pending = setTimeout(() => {
          pending = null;
          status.set(next);
        }, LOOP_GAP_MS);
        return;
      }
      status.set(next);
    },
    /** What the app itself asked for. Takes effect at once. */
    force(next: PlaybackStatus) {
      cancel();
      status.set(next);
    },
  };
}
