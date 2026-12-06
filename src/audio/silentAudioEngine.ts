/**
 * A fake AudioEngine that makes no sound.
 *
 * Used by tests to drive the whole player — including listening-time logging —
 * without a native module. Also the fallback if the real engine fails to set
 * up, so a broken audio stack degrades to an inert player rather than crashing
 * the screen.
 */
import {
  createStatusBroadcaster,
  type AudioEngine,
  type EngineTrack,
} from './audioEngine';

export type SilentAudioEngine = AudioEngine & {
  /** Tracks loaded so far, for assertions. */
  readonly loaded: EngineTrack[];
  /** Simulates the engine failing mid-playback. */
  simulateError(): void;
};

export function createSilentAudioEngine(): SilentAudioEngine {
  const status = createStatusBroadcaster('idle');
  const loaded: EngineTrack[] = [];
  let hasTrack = false;

  return {
    name: 'silent',
    loaded,
    async prepare() {},
    async load(track) {
      loaded.push(track);
      hasTrack = true;
      status.set('paused');
    },
    async play() {
      if (hasTrack) {
        status.set('playing');
      }
    },
    async pause() {
      if (status.get() === 'playing') {
        status.set('paused');
      }
    },
    async stop() {
      hasTrack = false;
      status.set('idle');
    },
    getStatus: status.get,
    subscribe: status.subscribe,
    simulateError() {
      status.set('error');
    },
  };
}
