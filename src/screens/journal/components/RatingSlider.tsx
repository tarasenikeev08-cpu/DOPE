/**
 * RatingSlider — a continuous slider that records a whole number 1–10.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * NO LIBRARY, AND WHY
 * ══════════════════════════════════════════════════════════════════════════
 * Built on PanResponder and Animated, both React Native core. The obvious
 * alternative, @react-native-community/slider, is a native module: it would
 * mean a pod install on a build done by hand, and its iOS implementation is
 * UISlider, which cannot do the one thing this control has to do — move
 * continuously while reporting integers. UISlider with `step` set snaps the
 * thumb; with no step it reports fractions. This needs both halves at once.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * CONTINUOUS THUMB, INTEGER VALUE
 * ══════════════════════════════════════════════════════════════════════════
 * The thumb is driven by `fraction`, an Animated.Value in 0–1 set directly
 * from the touch on every move. It tracks the finger exactly, so there is no
 * stepping and nothing to feel as notches. The number shown and the number
 * stored are `Math.round`ed off that same fraction, and `onChange` fires only
 * when the rounded integer actually changes — dragging across the width of one
 * step is silent.
 *
 * ON RELEASE IT SETTLES to the integer's exact position, over 120ms. That is a
 * deliberate exception to "no snapping": the thumb's resting place has to be
 * the truth about what was stored, and only the integer is stored. Without it
 * the thumb would sit between two values and then jump on the next mount,
 * which is the same inconsistency, just deferred and more confusing. 120ms
 * reads as settling rather than as a notch catching.
 *
 * All of it runs on the native driver — the fill is a scaleX transform and the
 * thumb a translateX, never a width or a left, so no frame touches layout.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * UNSET IS A REAL STATE
 * ══════════════════════════════════════════════════════════════════════════
 * The check-in is skippable, so a rating starts with NO value. An unset slider
 * shows an empty track and no thumb. It does not park the thumb at 5 and wait:
 * that would put a number on screen the user never gave, and a tap elsewhere
 * would store it. The first touch anywhere on the track sets the value, which
 * is one gesture — the same cost as the old tap-a-box.
 *
 * Clearing moved from "tap the chosen box again" to a Clear control that
 * appears only once there is something to clear. It shares the label row with
 * the anchor text, so the control is still two rows tall.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * A TICK AT EACH CROSSING, AND NOTHING IN THE MOTION CHANGES
 * ══════════════════════════════════════════════════════════════════════════
 * A continuous thumb with no feedback feels wobbly: the finger is moving but
 * nothing confirms the number underneath it changed. So each crossing into a
 * new integer fires one selection tick — the subtle one Apple's own pickers
 * use, not an impact.
 *
 * The feedback is HAPTIC ONLY. Nothing below quantises, snaps or steps the
 * thumb; the tick hangs off the same `rounded !== valueRef.current` test that
 * already decided when to report a new value, so it fires at the moment the
 * number changes and the gesture is untouched. The tick tells you a boundary
 * went past; it does not put one in the way.
 *
 * Ticks are throttled to one per 40ms. See MIN_TICK_INTERVAL_MS: a fast flick
 * crosses nine steps in a fraction of a second, and unthrottled that is a
 * buzz, not nine ticks.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * NOT EVERYONE CAN DRAG
 * ══════════════════════════════════════════════════════════════════════════
 * A drag gesture is unavailable to a screen reader user and hard for anyone
 * with a tremor or limited dexterity. The track is `accessibilityRole
 * "adjustable"` with real increment and decrement actions, so VoiceOver's
 * swipe up and down move it one step at a time and read the value back. The
 * touch area is a full 44pt tall even though the visible track is a hairline.
 */
import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  LayoutChangeEvent,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
  type AccessibilityActionEvent,
} from 'react-native';
import { Eyebrow } from '../../../components/Eyebrow';
import { createSelectionTicker } from '../../../haptics';
import { colors, radius, spacing, typography } from '../../../theme';
import { MIN_TOUCH_TARGET, hp, wp } from '../../../utils/proportions';

/** The scale, in one place. Every rating input in the journal uses it. */
export const RATING_MIN = 1;
export const RATING_MAX = 10;

/** How long the thumb takes to settle onto its integer after release. */
const SETTLE_MS = 120;

const TRACK_HEIGHT = hp(4);
const THUMB_SIZE = wp(26);

export type RatingSliderProps = {
  label: string;
  value: number | null;
  /** e.g. 'Low → High' — states which end means what. */
  anchorLabel: string;
  /** Always a whole number in RATING_MIN..RATING_MAX. */
  onChange: (value: number) => void;
  /** Returns the rating to unset. Keeps the day legitimately skippable. */
  onClear: () => void;
  disabled?: boolean;
};

/** Position in 0–1 for a stored integer. */
export function fractionForValue(value: number): number {
  return (value - RATING_MIN) / (RATING_MAX - RATING_MIN);
}

/** The integer a continuous position represents. */
export function valueForFraction(fraction: number): number {
  const clamped = Math.min(1, Math.max(0, fraction));
  return Math.round(RATING_MIN + clamped * (RATING_MAX - RATING_MIN));
}

export function RatingSlider({
  label,
  value,
  anchorLabel,
  onChange,
  onClear,
  disabled = false,
}: RatingSliderProps) {
  const [trackWidth, setTrackWidth] = useState(0);

  // The continuous position. Mirrored in a ref because the pan handlers are
  // created once and cannot read state.
  const fraction = useRef(
    new Animated.Value(value === null ? 0 : fractionForValue(value)),
  ).current;
  const widthRef = useRef(0);
  const valueRef = useRef(value);
  valueRef.current = value;

  // Keep the thumb honest when the value changes from outside a drag — a
  // loaded entry, a Clear, an accessibility action.
  const draggingRef = useRef(false);
  const lastSyncedRef = useRef(value);
  if (!draggingRef.current && lastSyncedRef.current !== value) {
    lastSyncedRef.current = value;
    fraction.setValue(value === null ? 0 : fractionForValue(value));
  }

  /**
   * One ticker per slider, so three ratings on one screen keep separate
   * throttles and the first tick of each drag always lands.
   */
  const ticker = useRef(createSelectionTicker()).current;

  const onTrackLayout = useCallback((event: LayoutChangeEvent) => {
    const next = event.nativeEvent.layout.width;
    widthRef.current = next;
    setTrackWidth(next);
  }, []);

  const emitFor = useCallback(
    (x: number) => {
      const width = widthRef.current;
      if (width <= 0) {
        return;
      }
      const next = Math.min(1, Math.max(0, x / width));
      // The thumb follows the finger exactly: no quantising here.
      fraction.setValue(next);
      const rounded = valueForFraction(next);
      if (rounded !== valueRef.current) {
        valueRef.current = rounded;
        lastSyncedRef.current = rounded;
        // The crossing and the tick are the same event, by construction.
        ticker.tick();
        onChange(rounded);
      }
    },
    [fraction, onChange, ticker],
  );

  const settle = useCallback(() => {
    draggingRef.current = false;
    ticker.end();
    const current = valueRef.current;
    if (current === null) {
      return;
    }
    Animated.timing(fraction, {
      toValue: fractionForValue(current),
      duration: SETTLE_MS,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [fraction, ticker]);

  /**
   * Where the track's left edge sits on the page.
   *
   * Taken at grant from `pageX - locationX`, which is exactly that offset,
   * rather than from a `measure()` call: the gesture already carries both
   * numbers, and a measure would be a second source of truth that can be stale
   * after a scroll.
   */
  const trackOriginRef = useRef(0);

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => !disabled,
        onMoveShouldSetPanResponder: () => !disabled,
        // Claim the gesture before the ScrollView can read it as a scroll.
        onPanResponderTerminationRequest: () => false,
        onShouldBlockNativeResponder: () => true,
        onPanResponderGrant: event => {
          draggingRef.current = true;
          // Warms the Taptic Engine so the first tick is not a frame late.
          ticker.begin();
          const { locationX, pageX } = event.nativeEvent;
          trackOriginRef.current = pageX - locationX;
          emitFor(locationX);
        },
        onPanResponderMove: (_event, gesture) => {
          // moveX is page-relative; locationX is only correct at grant.
          emitFor(gesture.moveX - trackOriginRef.current);
        },
        onPanResponderRelease: settle,
        onPanResponderTerminate: settle,
      }),
    [disabled, emitFor, settle, ticker],
  );

  const step = useCallback(
    (delta: number) => {
      const from = valueRef.current;
      // An unset slider enters at the floor and is swiped up from there,
      // whichever way the first swipe went: assuming a midpoint would put a
      // number on screen that the user never chose.
      const next =
        from === null
          ? RATING_MIN
          : Math.min(RATING_MAX, Math.max(RATING_MIN, from + delta));
      if (next !== from) {
        valueRef.current = next;
        lastSyncedRef.current = next;
        fraction.setValue(fractionForValue(next));
        onChange(next);
      }
    },
    [fraction, onChange],
  );

  const onAccessibilityAction = useCallback(
    (event: AccessibilityActionEvent) => {
      if (disabled) {
        return;
      }
      if (event.nativeEvent.actionName === 'increment') {
        step(1);
      } else if (event.nativeEvent.actionName === 'decrement') {
        step(-1);
      }
    },
    [disabled, step],
  );

  const travel = Math.max(0, trackWidth - THUMB_SIZE);
  const thumbShift = fraction.interpolate({
    inputRange: [0, 1],
    outputRange: [0, travel],
    extrapolate: 'clamp',
  });
  const fillScale = fraction.interpolate({
    inputRange: [0, 1],
    outputRange: [0.0001, 1],
    extrapolate: 'clamp',
  });

  const isSet = value !== null;

  return (
    <View>
      <View style={styles.labelRow}>
        <Eyebrow>{label}</Eyebrow>
        {isSet ? (
          <View style={styles.valueGroup}>
            <Text style={styles.value} maxFontSizeMultiplier={1.6}>
              {value}
              <Text style={styles.valueOf}> / {RATING_MAX}</Text>
            </Text>
            <Pressable
              onPress={onClear}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityLabel={`Clear ${label.toLowerCase()} rating`}
              // The label is ~11pt tall, so 16 top and bottom gave 43pt — one
              // point under the minimum, which a test caught. 17 takes it to
              // 45 without adding a row to a screen that has to stay short.
              hitSlop={{ top: 17, bottom: 17, left: 12, right: 8 }}
            >
              {({ pressed }) => (
                <Text
                  style={[styles.clear, pressed && styles.clearPressed]}
                  maxFontSizeMultiplier={1.6}
                >
                  Clear
                </Text>
              )}
            </Pressable>
          </View>
        ) : (
          // The anchor matters most before you have answered; the number
          // matters most after. Swapping them keeps this to two rows.
          <Text style={styles.anchor} maxFontSizeMultiplier={1.6}>
            {anchorLabel}
          </Text>
        )}
      </View>

      <View
        {...responder.panHandlers}
        onLayout={onTrackLayout}
        collapsable={false}
        style={styles.touchArea}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityHint={anchorLabel}
        accessibilityState={{ disabled }}
        accessibilityValue={
          isSet
            ? {
                min: RATING_MIN,
                max: RATING_MAX,
                now: value,
                text: `${value} of ${RATING_MAX}`,
              }
            : { min: RATING_MIN, max: RATING_MAX, text: 'Not rated' }
        }
        accessibilityActions={ACCESSIBILITY_ACTIONS}
        onAccessibilityAction={onAccessibilityAction}
      >
        <View style={[styles.track, disabled && styles.trackDisabled]}>
          {isSet ? (
            <Animated.View
              style={[styles.fill, { transform: [{ scaleX: fillScale }] }]}
            />
          ) : null}
        </View>

        {isSet ? (
          <Animated.View
            testID={`rating-thumb-${label.toLowerCase()}`}
            style={[
              styles.thumb,
              disabled && styles.thumbDisabled,
              { transform: [{ translateX: thumbShift }] },
            ]}
          />
        ) : null}
      </View>
    </View>
  );
}

const ACCESSIBILITY_ACTIONS = [
  { name: 'increment', label: 'Increase' },
  { name: 'decrement', label: 'Decrease' },
] as const;

const styles = StyleSheet.create({
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  anchor: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    flexShrink: 1,
    textAlign: 'right',
  },
  valueGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  value: {
    color: colors.textValue,
    fontSize: wp(typography.fontSize.value),
    fontWeight: typography.fontWeight.semibold,
    ...typography.tabularNums,
  },
  valueOf: {
    color: colors.textLabel,
    fontWeight: typography.fontWeight.regular,
  },
  clear: {
    color: colors.textLabel,
    fontSize: wp(typography.fontSize.micro),
    letterSpacing: typography.letterSpacing.label,
    textTransform: 'uppercase',
  },
  clearPressed: {
    color: colors.textPrimary,
  },
  /**
   * 44pt of touch for a 4pt track. An absolute floor, not a proportional one:
   * a finger is the same size on every phone.
   */
  touchArea: {
    minHeight: MIN_TOUCH_TARGET,
    justifyContent: 'center',
  },
  track: {
    height: TRACK_HEIGHT,
    borderRadius: radius.pill,
    backgroundColor: colors.progressTrack,
    overflow: 'hidden',
  },
  trackDisabled: {
    opacity: 0.5,
  },
  fill: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.progressFill,
    borderRadius: radius.pill,
    // scaleX grows from the left edge rather than the centre.
    transformOrigin: 'left',
  },
  thumb: {
    position: 'absolute',
    left: 0,
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    backgroundColor: colors.accentFill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.background,
  },
  thumbDisabled: {
    opacity: 0.5,
  },
});
