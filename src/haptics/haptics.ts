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
import { NativeModules, Platform } from 'react-native';
import { prefersReducedMotion } from '../utils/reduceMotion';

export {
  startWatchingReduceMotion,
  __setReduceMotionForTest,
  __resetReduceMotionForTest as __resetHapticsForTest,
} from '../utils/reduceMotion';

type HapticsNativeModule = {
  /** Warms the Taptic Engine at the start of a gesture. */
  prepare(): void;
  /** One selection tick. */
  selectionChanged(): void;
  /** Lets the engine spin down at the end of a gesture. */
  finish(): void;
};

/**
 * The shortest gap between two ticks.
 *
 * A drag reports at the display's refresh rate, and the rating slider's ten
 * steps sit about 30pt apart on a 300pt track — so a quick flick across the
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
      if (prefersReducedMotion()) {
        return;
      }
      // A fresh gesture always gets its first tick, however soon it follows
      // the last one.
      lastTickMs = Number.NEGATIVE_INFINITY;
      nativeModule()?.prepare();
    },

    tick() {
      if (prefersReducedMotion()) {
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
      nativeModule()?.finish?.();
    },
  };
}
