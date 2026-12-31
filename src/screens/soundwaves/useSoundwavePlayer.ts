/**
 * Binds the screen to the app-wide playback controller.
 *
 * The controller outlives this hook — audio continues when the tab unmounts or
 * the app is backgrounded — so the hook only subscribes to it. It never starts
 * or stops a focus session itself.
 */
import { useEffect, useState } from 'react';
import { useDataLayer } from '../../data/DataProvider';
import {
  getPlaybackController,
  type PlaybackController,
  type PlaybackSnapshot,
} from '../../audio/playbackController';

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
  controller: PlaybackController | null;
  ready: boolean;
};

export function useSoundwavePlayer(): SoundwavePlayer {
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
        setSnapshot(next.getSnapshot());
        // Reconciles a session orphaned by a previous run.
        await next.prepare();
        if (!cancelled) {
          setSnapshot(next.getSnapshot());
        }
      })
      .catch(() => {
        // getPlaybackController already falls back to a silent engine; there
        // is nothing further to recover here.
      });
    return () => {
      cancelled = true;
    };
  }, [data]);

  useEffect(() => {
    if (!controller) {
      return;
    }
    setSnapshot(controller.getSnapshot());
    return controller.subscribe(() => {
      setSnapshot(controller.getSnapshot());
    });
  }, [controller]);

  return { snapshot, controller, ready: controller !== null };
}
