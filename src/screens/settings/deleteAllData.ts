/**
 * Delete my data — the actual erasure.
 *
 * Kept out of the screen so it can be tested directly, and so there is exactly
 * one implementation of "wipe everything".
 *
 * It is a real delete, not a flag: `resetAllData` issues a DELETE against every
 * data table in one transaction. The only thing left behind is
 * `schema_migrations`, which records the database's shape rather than anything
 * about the user — keeping it means the app does not try to re-run migrations
 * against tables that already exist.
 */
import type { DataLayer } from '../../data';
import { getPlaybackController } from '../../audio/playbackController';
import { clearWidgetSnapshot } from '../../widget';

export async function deleteAllData(
  data: DataLayer,
  /** Resolves once any score recompute already running has finished. */
  scoresIdle: () => Promise<void> = async () => undefined,
): Promise<void> {
  // Stop audio FIRST. Otherwise playback carries on into a wiped app, and the
  // controller is left holding a session id whose row no longer exists — so
  // the next pause would try to close a session that is gone.
  try {
    const controller = await getPlaybackController(data);
    await controller.stop();
  } catch {
    // Audio is not essential to erasing data; never block the delete on it.
  }

  // Stopping audio ends a session, which starts a score recompute. Wiping
  // under it would let it write a score back into the emptied database.
  await scoresIdle();

  await data.resetAllData();

  // The widget holds a copy of the score OUTSIDE the database, in the shared
  // App Group container. Wiping the database alone would leave the old score
  // sitting on the home screen, which is exactly the "not a soft flag"
  // promise this screen makes. Last, so nothing can publish it again.
  await clearWidgetSnapshot();
}
