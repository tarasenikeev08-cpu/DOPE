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
