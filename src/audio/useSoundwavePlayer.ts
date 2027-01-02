/**
 * Binds a component to the app-wide playback controller.
 *
 * The controller outlives this hook: audio continues when a tab unmounts or the
 * app is backgrounded. So the hook only subscribes to it, and the Sound screen
 * and the mini-player, which both use it, always agree.
 */
import { useCallback, useEffect, useState } from 'react';
import { useDataLayer } from '../data/DataProvider';
import {
  getPlaybackController,
  type PlaybackController,
  type PlaybackSnapshot,
} from './playbackController';
import {
  findTrack,
  SOUNDWAVE_LIBRARY,
  type SoundwaveTrack,
} from './soundwaveLibrary';

const IDLE: PlaybackSnapshot = {
  status: 'idle',
  trackId: null,
  sessionId: null,
  elapsedMs: 0,
  playingSinceMs: null,
  error: null,
};

export type SoundwavePlayer = {
  snapshot: PlaybackSnapshot;
  /** What is playing or paused. Null until something has been chosen. */
  loaded: SoundwaveTrack | null;
  /** The same, or the first track in the library until there is one. */
  shown: SoundwaveTrack;
  isPlaying: boolean;
  ready: boolean;
  /** Plays it, or pauses and resumes it if it is the one already loaded. */
  select: (track: SoundwaveTrack) => Promise<void>;
};

export function useSoundwavePlayer({
  prepareOnMount = false,
}: {
  /**
   * Sets the native player up straight away, so the first tap is not the one
   * that waits for it. Only for a screen someone opens to play something: the
   * mini-player is on screen from launch, and leaves it to the first tap.
   */
  prepareOnMount?: boolean;
} = {}): SoundwavePlayer {
  const data = useDataLayer();
  const [controller, setController] = useState<PlaybackController | null>(null);
  const [snapshot, setSnapshot] = useState<PlaybackSnapshot>(IDLE);

  useEffect(() => {
    let cancelled = false;
    getPlaybackController(data)
      .then(async next => {
        if (cancelled) {
          return;
        }
        setController(next);
        if (prepareOnMount) {
          // Also reconciles a session orphaned by a previous run.
          await next.prepare();
        }
      })
      .catch(() => {
        // getPlaybackController already falls back to a silent engine; there
        // is nothing further to recover here.
      });
    return () => {
      cancelled = true;
    };
  }, [data, prepareOnMount]);

  useEffect(() => {
    if (!controller) {
      return;
    }
    setSnapshot(controller.getSnapshot());
    return controller.subscribe(() => {
      setSnapshot(controller.getSnapshot());
    });
  }, [controller]);

  const select = useCallback(
    async (track: SoundwaveTrack) => {
      if (!controller) {
        return;
      }
      // Does nothing after the first time.
      await controller.prepare().catch(() => undefined);
      if (controller.getSnapshot().trackId === track.id) {
        await controller.toggle();
      } else {
        await controller.playTrack(track);
      }
    },
    [controller],
  );

  const loaded = snapshot.trackId === null ? null : findTrack(snapshot.trackId);
  return {
    snapshot,
    loaded,
    shown: loaded ?? SOUNDWAVE_LIBRARY[0],
    isPlaying: snapshot.status === 'playing',
    ready: controller !== null,
    select,
  };
}
