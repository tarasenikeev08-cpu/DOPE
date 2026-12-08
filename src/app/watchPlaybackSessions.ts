/**
 * Bridges "a focus session just ended" to the Focus Score engine.
 *
 * Lives in the app layer, not in src/scoring, so the scoring engine does not
 * depend on the audio stack. It is handed to FocusScoreSyncProvider, which
 * calls it with the live data layer.
 *
 * A session can end without any screen being mounted — the lock-screen
 * transport, or audio stopping while the app is backgrounded — so watching the
 * controller is the only reliable signal. The transition that matters is the
 * snapshot's sessionId going from set to null, which is exactly when
 * `focusSessions.end()` has written the session's duration.
 */
import { getPlaybackController } from '../audio/playbackController';
import type { DataLayer } from '../data';

export function watchPlaybackSessions(
  data: DataLayer,
  onSessionEnded: () => void,
): () => void {
  let unsubscribe: (() => void) | undefined;
  let cancelled = false;

  getPlaybackController(data)
    .then(controller => {
      if (cancelled) {
        return;
      }
      let previousSessionId = controller.getSnapshot().sessionId;
      unsubscribe = controller.subscribe(() => {
        const { sessionId } = controller.getSnapshot();
        if (previousSessionId !== null && sessionId === null) {
          onSessionEnded();
        }
        previousSessionId = sessionId;
      });
    })
    .catch(() => {
      // No player, no session-end signal. Launch and foreground catch-ups
      // still pick the session up, so this is a degradation, not a failure.
    });

  return () => {
    cancelled = true;
    unsubscribe?.();
  };
}
