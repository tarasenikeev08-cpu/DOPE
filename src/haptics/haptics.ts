/**
 * Selection haptics — the subtle tick, and the rules about when NOT to fire it.
 *
 * The native side is a tiny Objective-C module with three methods. It is
 * OPTIONAL by design, exactly like the widget bridge: on Android, in Jest, and
 * in any build where HapticsBridge has not been added to the Xcode target,
 * `NativeModules.HapticsBridge` is simply absent and every call here becomes a
 * no-op. Feedback is a refinement; its absence must never break the control it
 * decorates.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * THREE GATES, FOR THREE DIFFERENT REASONS
 * ══════════════════════════════════════════════════════════════════════════
 *
 *  1. SYSTEM HAPTICS — Settings > Sounds & Haptics. Not readable from any
 *     public API, and it does not need to be: UIFeedbackGenerator honours it
 *     itself and does nothing when it is off. Nothing here guesses at it.
 *
 *  2. REDUCE MOTION — read through AccessibilityInfo and re-read whenever iOS
 *     says it changed. A stricter gate than (1), and a deliberate reading of
 *     the setting: someone who has asked for less movement is asking for a
 *     calmer interface, and an unrequested buzz under the thumb is part of
 *     what they are turning down. Erring toward silence costs a user who
 *     wanted ticks a refinement; erring the other way gives a user who asked
 *     for calm a surprise in their hand.
 *
 *  3. THE THROTTLE — see MIN_TICK_INTERVAL_MS below.
 *
 * The gates are all checked SYNCHRONOUSLY at tick time against a cached flag,
 * because a tick is only in time if it goes out in the same frame as the
 * crossing that caused it. Awaiting an accessibility read per tick would put
 * the feedback a frame or two behind the finger, which is worse than none.
 */
import { AccessibilityInfo, NativeModules, Platform } from 'react-native';

type HapticsNativeModule = {
  /** Warms the Taptic Engine at the start of a gesture. */
  prepare(): void;
  /** One selection tick. */
  selectionChanged(): void;
  /** Lets the engine spin down at the end of a gesture. */
  release(): void;
};

/**
 * The shortest gap between two ticks.
 *
 * A drag reports at the display's refresh rate, and the rating slider's ten
 * steps sit about 33pt apart on a 300pt track — so a quick flick across the
 * whole thing crosses nine of them in well under a second. Unthrottled that is
 * a buzz rather than nine ticks, and the Taptic Engine starts dropping and
 * overlapping them anyway.
 *
 * 40ms caps it at 25 ticks a second. Slow and ordinary drags are unaffected:
 * every crossing still ticks. A deliberately fast sweep loses some, which is
 * the right trade — the brief is at most one tick per integer crossed, and
 * fewer is better than a smear.
 */
export const MIN_TICK_INTERVAL_MS = 40;

function nativeModule(): HapticsNativeModule | null {
  if (Platform.OS !== 'ios') {
    return null;
  }
  const candidate = (
    NativeModules as { HapticsBridge?: Partial<HapticsNativeModule> }
  ).HapticsBridge;

  return typeof candidate?.selectionChanged === 'function' &&
    typeof candidate?.prepare === 'function'
    ? (candidate as HapticsNativeModule)
    : null;
}

/** True when this build can actually produce a tick. */
export function isHapticsSupported(): boolean {
  return nativeModule() !== null;
}

/**
 * Cached because the gate has to be read synchronously at tick time.
 *
 * THREE states, not two. `null` means "not read yet", and it blocks ticks just
 * as `true` does: until the setting is known, staying silent is the only safe
 * direction to be wrong in. A user who wanted ticks loses them for the
 * millisecond or two before the read resolves; the alternative is buzzing at
 * someone who asked for calm.
 *
 * In practice the read lands long before anyone can drag a slider — the
 * watcher starts at import time in App.tsx. This is about which way to fail,
 * not about a delay anyone will feel.
 */
let reduceMotion: boolean | null = null;
let watching = false;

/** The gate, with "unknown" counted as "reducing". */
function hapticsAllowed(): boolean {
  return reduceMotion === false;
}

/**
 * Starts tracking Reduce Motion. Idempotent, and safe to call where the API is
 * unavailable — the flag simply stays at its silent default.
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
      // An unreadable setting is not an app error. Default to silence.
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
export function __resetHapticsForTest(): void {
  reduceMotion = null;
  watching = false;
}

/**
 * One selection ticker per gesture.
 *
 * Holding the throttle per instance rather than in a module-level variable
 * means two sliders dragged in sequence do not silence each other's first
 * tick, and nothing leaks between tests.
 */
export type SelectionTicker = {
  /** Call at the start of a gesture. */
  begin(): void;
  /** Call when the value crosses to a new step. Returns whether it ticked. */
  tick(): boolean;
  /** Call at the end of a gesture. */
  end(): void;
};

export function createSelectionTicker(
  now: () => number = () => Date.now(),
): SelectionTicker {
  let lastTickMs = Number.NEGATIVE_INFINITY;

  return {
    begin() {
      if (!hapticsAllowed()) {
        return;
      }
      // A fresh gesture always gets its first tick, however soon it follows
      // the last one.
      lastTickMs = Number.NEGATIVE_INFINITY;
      nativeModule()?.prepare();
    },

    tick() {
      if (!hapticsAllowed()) {
        return false;
      }
      const module = nativeModule();
      if (module === null) {
        return false;
      }
      const at = now();
      if (at - lastTickMs < MIN_TICK_INTERVAL_MS) {
        return false;
      }
      lastTickMs = at;
      module.selectionChanged();
      return true;
    },

    end() {
      nativeModule()?.release();
    },
  };
}
