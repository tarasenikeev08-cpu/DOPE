/**
 * The Reduce Motion setting, readable synchronously.
 *
 * iOS only answers this asynchronously, but a tick or an animation has to
 * decide the moment it happens. So the setting is watched from launch (App.tsx)
 * and the last known answer kept here.
 *
 * THREE states, not two. `null` means "not read yet" and counts as reduced:
 * until the setting is known, staying still and silent is the only safe
 * direction to be wrong in. In practice the read lands long before anyone can
 * touch anything.
 */
import { AccessibilityInfo } from 'react-native';

let reduceMotion: boolean | null = null;
let watching = false;

/** True when motion should be avoided, including before the setting is known. */
export function prefersReducedMotion(): boolean {
  return reduceMotion !== false;
}

/**
 * Starts tracking Reduce Motion. Idempotent, and safe to call where the API is
 * unavailable — the answer simply stays at its still, silent default.
 */
export function startWatchingReduceMotion(): void {
  if (watching) {
    return;
  }
  watching = true;
  AccessibilityInfo.isReduceMotionEnabled?.()
    .then(enabled => {
      reduceMotion = enabled;
    })
    .catch(() => {
      // An unreadable setting is not an app error.
      reduceMotion = true;
    });
  AccessibilityInfo.addEventListener?.('reduceMotionChanged', enabled => {
    reduceMotion = enabled;
  });
}

/** Visible for tests. */
export function __setReduceMotionForTest(value: boolean): void {
  reduceMotion = value;
  watching = true;
}

/** Visible for tests. Returns to the "not read yet" state. */
export function __resetReduceMotionForTest(): void {
  reduceMotion = null;
  watching = false;
}
