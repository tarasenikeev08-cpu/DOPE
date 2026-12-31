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
 * from the touch on every move. It follows the finger continuously (eased by at
 * most a point; see MAGNETISM), so there is no stepping and nothing to feel as
 * notches. The number shown and the number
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
 * would store it. One tap anywhere on the track sets the value — the same cost
 * as the old tap-a-box.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * A SCROLL IS NOT AN ANSWER
 * ══════════════════════════════════════════════════════════════════════════
 * Three of these are stacked on a scrolling page, so many scrolls start with a
 * finger on one. Touching down therefore records nothing. The gesture has to
 * declare itself first:
 *
 *  · lifted without moving      a tap: the value under the finger is set;
 *  · moved mostly sideways      a drag: the value follows from here on, and
 *                               the page is told to hold still;
 *  · moved mostly up or down    a scroll: nothing is set, whatever happens next.
 *
 * React Native cannot stop a native ScrollView from scrolling on behalf of a
 * view inside it, so holding the page still is the parent's job, through
 * `onDragActiveChange`.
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
import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';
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
import { Card } from '../../../components/Card';
import { Stat } from '../../../components/Stat';
import { createSelectionTicker } from '../../../haptics';
import {
  colors,
  radius,
  spacing,
  typography,
  useSection,
} from '../../../theme';
import { MIN_TOUCH_TARGET, hp, wp } from '../../../utils/proportions';
import { prefersReducedMotion } from '../../../utils/reduceMotion';

/** The scale, in one place. Every rating input in the journal uses it. */
export const RATING_MIN = 1;
export const RATING_MAX = 10;

/** How long the thumb takes to settle onto its integer after release. */
const SETTLE_MS = 120;

/**
 * ══════════════════════════════════════════════════════════════════════════
 * MAGNETISM — THE ONE NUMBER TO TURN
 * ══════════════════════════════════════════════════════════════════════════
 * How strongly the thumb is drawn toward whole numbers, 0 to 1.
 *
 *   0     Off. A purely linear thumb — what this control did before.
 *   0.3   Shipped default. The thumb moves at about 70% of finger speed right
 *         on a value and about 1.15x between values, a drift of roughly 1pt at
 *         its widest on a 300pt track. Barely visible as lingering, and well
 *         clear of anything that could read as resistance.
 *   0.45  The first value tried. Noticeably more present at 0.55x and 1.44pt;
 *         a reasonable next stop if 0.3 does not help enough.
 *   1     Maximum. The thumb stops dead on each value before moving on, which
 *         IS a notched feel. Do not ship this.
 *
 * Turn this one constant and rebuild — nothing else needs touching. If it ever
 * reads as the thumb jumping or clicking into place, it is too high: the brief
 * is to err well on the side of too subtle, so come down rather than up.
 *
 * Measured on a 300pt track: at 0.3 the detent-to-midpoint velocity ratio is
 * 1.6x and the widest drift 0.96pt; at 0.45, 2.2x and 1.44pt. At 0.7 the ratio
 * is already 4.5x and the drift 2.25pt, which is where it starts to read as
 * sticky. At 1 the thumb's velocity at a detent is literally zero.
 */
export const MAGNETISM = 0.3;

const TRACK_HEIGHT = hp(spacing.sm);
/** Exported for tests, which have to know where the ends of the scale are. */
export const THUMB_SIZE = wp(26);

/** How far a finger moves, in points, before a touch counts as a drag. */
const DRAG_SLOP = 4;

export type RatingSliderProps = {
  label: string;
  value: number | null;
  /** e.g. 'Low → High' — states which end means what. */
  anchorLabel: string;
  /** Always a whole number in RATING_MIN..RATING_MAX. */
  onChange: (value: number) => void;
  /** Returns the rating to unset. Keeps the day legitimately skippable. */
  onClear: () => void;
  /** True while a drag owns the touch: the scrolling parent should hold still. */
  onDragActiveChange?: (active: boolean) => void;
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

/**
 * Position in 0–1 for a touch at `x` on a track `width` points wide.
 *
 * The thumb's CENTRE travels from half a thumb in at one end to half a thumb
 * in at the other, so the touch is measured over that same span. Measuring it
 * over the full width would put the thumb up to 13pt away from the finger at
 * the ends.
 */
export function fractionForTouch(x: number, width: number): number {
  const travel = width - THUMB_SIZE;
  if (travel <= 0) {
    return 0;
  }
  return Math.min(1, Math.max(0, (x - THUMB_SIZE / 2) / travel));
}

/**
 * Bends a raw touch position toward the nearest whole number.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * MAGNETISM, NOT SNAPPING — AND THE DIFFERENCE IS STRUCTURAL
 * ══════════════════════════════════════════════════════════════════════════
 * Inside each step, the position between one value and the next is eased with
 * a smoothstep blended against the straight line by `strength`. Smoothstep is
 * flat at both ends and steep in the middle, so the thumb moves a little
 * SLOWER than the finger while it is near a value and a little faster while it
 * is between two — it lingers where landing matters and hurries through where
 * it does not.
 *
 * Four properties make this a bias rather than a snap, and the tests hold each
 * one:
 *
 *  · MONOTONIC. The thumb never moves against the finger and never reverses.
 *    A snap does both, which is what makes it feel like a click.
 *  · CONTINUOUS. No discontinuity anywhere, so there is no frame in which the
 *    thumb jumps.
 *  · IDENTITY AT THE DETENTS. w(0) = 0 and w(1) = 1, so a thumb resting on a
 *    value is exactly on it — the same place the release animation targets.
 *  · IDENTITY AT THE MIDPOINT. w(0.5) = 0.5, so the position where the VALUE
 *    changes is untouched.
 *
 * That last one is why this is safe. The displayed value and the haptic tick
 * are computed from the RAW position, never from this one, so which number a
 * given finger position produces is identical with magnetism at 0 or at 1.
 * The bias moves the thumb, not the reading. Every value stays exactly as
 * reachable as it was.
 *
 * @param fraction raw position in 0–1
 * @param strength 0 (off) to 1 (maximum); see MAGNETISM
 */
export function magnetisedFraction(
  fraction: number,
  strength: number = MAGNETISM,
): number {
  const clamped = Math.min(1, Math.max(0, fraction));
  const pull = Math.min(1, Math.max(0, strength));
  if (pull === 0) {
    return clamped;
  }

  const steps = RATING_MAX - RATING_MIN;
  const scaled = clamped * steps;
  const index = Math.min(steps - 1, Math.floor(scaled));
  // Where we are between this value and the next, 0–1.
  const t = scaled - index;

  // Flat at both ends, steep in the middle.
  const smooth = t * t * (3 - 2 * t);
  const eased = t + (smooth - t) * pull;

  return (index + eased) / steps;
}

/** What the current touch has turned out to be. See the header. */
type Gesture = 'none' | 'undecided' | 'drag' | 'scroll';

export function RatingSlider({
  label,
  value,
  anchorLabel,
  onChange,
  onClear,
  onDragActiveChange,
  disabled = false,
}: RatingSliderProps) {
  const [trackWidth, setTrackWidth] = useState(0);

  // The continuous position.
  const fraction = useRef(
    new Animated.Value(value === null ? 0 : fractionForValue(value)),
  ).current;
  const widthRef = useRef(0);
  const valueRef = useRef(value);
  const gestureRef = useRef<Gesture>('none');
  /** The touch-down position, relative to the track. */
  const startXRef = useRef(0);

  /**
   * One ticker per slider, so three ratings on one screen keep separate
   * throttles and the first tick of each drag always lands.
   */
  const ticker = useRef(createSelectionTicker()).current;

  // The responder is created once, so it reads the current props from here.
  // Recreating it on each render would swap it out in the middle of a drag,
  // because every integer crossed re-renders this component.
  const latest = useRef({ disabled, onChange, onDragActiveChange });
  useLayoutEffect(() => {
    latest.current = { disabled, onChange, onDragActiveChange };
  });

  // Keep the thumb honest when the value changes from outside a drag — a
  // loaded entry, a Clear. valueRef already matches for a change made here.
  useLayoutEffect(() => {
    if (gestureRef.current === 'drag' || valueRef.current === value) {
      return;
    }
    valueRef.current = value;
    fraction.setValue(value === null ? 0 : fractionForValue(value));
  }, [fraction, value]);

  const onTrackLayout = useCallback((event: LayoutChangeEvent) => {
    const next = event.nativeEvent.layout.width;
    widthRef.current = next;
    setTrackWidth(next);
  }, []);

  const [responder] = useState(() => {
    const moveTo = (x: number) => {
      const width = widthRef.current;
      if (width <= 0) {
        return;
      }
      const next = fractionForTouch(x, width);
      // The THUMB is eased toward whole numbers; the VALUE below is read from
      // the raw position, so the bias never changes which number you get.
      fraction.setValue(magnetisedFraction(next));
      const rounded = valueForFraction(next);
      if (rounded !== valueRef.current) {
        valueRef.current = rounded;
        // The crossing and the tick are the same event, by construction.
        ticker.tick();
        latest.current.onChange(rounded);
      }
    };

    const finish = () => {
      const wasDrag = gestureRef.current === 'drag';
      gestureRef.current = 'none';
      ticker.end();
      if (wasDrag) {
        latest.current.onDragActiveChange?.(false);
      }
      const current = valueRef.current;
      if (current === null) {
        return;
      }
      const target = fractionForValue(current);
      if (prefersReducedMotion()) {
        fraction.setValue(target);
        return;
      }
      Animated.timing(fraction, {
        toValue: target,
        duration: SETTLE_MS,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start();
    };

    return PanResponder.create({
      onStartShouldSetPanResponder: () => !latest.current.disabled,
      onMoveShouldSetPanResponder: () => false,
      // A drag keeps the touch. Anything else may be handed to the page.
      onPanResponderTerminationRequest: () => gestureRef.current !== 'drag',
      onPanResponderGrant: event => {
        gestureRef.current = 'undecided';
        // Relative to this view, because the track and thumb inside it take no
        // touches: otherwise a touch on the thumb would be measured from the
        // thumb's own corner.
        startXRef.current = event.nativeEvent.locationX;
        // Warms the Taptic Engine so the first tick is not a frame late.
        ticker.begin();
      },
      onPanResponderMove: (_event, { dx, dy }) => {
        if (gestureRef.current === 'undecided') {
          if (Math.max(Math.abs(dx), Math.abs(dy)) < DRAG_SLOP) {
            return;
          }
          gestureRef.current = Math.abs(dx) >= Math.abs(dy) ? 'drag' : 'scroll';
          if (gestureRef.current === 'drag') {
            latest.current.onDragActiveChange?.(true);
          }
        }
        if (gestureRef.current === 'drag') {
          moveTo(startXRef.current + dx);
        }
      },
      onPanResponderRelease: () => {
        if (gestureRef.current === 'undecided') {
          moveTo(startXRef.current);
        }
        finish();
      },
      // The system took the touch away. A drag keeps the last number shown; a
      // touch that never declared itself sets nothing.
      onPanResponderTerminate: finish,
    });
  });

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
  // The fill ends under the thumb's centre, so the two never disagree.
  const fillScale = fraction.interpolate({
    inputRange: [0, 1],
    outputRange:
      travel > 0
        ? [THUMB_SIZE / 2 / trackWidth, (THUMB_SIZE / 2 + travel) / trackWidth]
        : [0.0001, 1],
    extrapolate: 'clamp',
  });

  const isSet = value !== null;
  const section = useSection();

  return (
    <Card style={styles.card}>
      <View style={styles.labelRow}>
        {/*
          The pairing holds its place before there is a rating, so answering
          does not make the card taller. A dash is not a number: nothing here
          suggests a midpoint the user did not choose.
        */}
        <Stat
          label={label}
          value={isSet ? String(value) : '—'}
          unit={isSet ? `of ${RATING_MAX}` : undefined}
          valueColor={isSet ? undefined : colors.textMuted}
        />
        {isSet ? (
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
        ) : (
          // The anchor matters most before you have answered; a way back
          // matters most after.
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
        <View
          pointerEvents="none"
          style={[styles.track, disabled && styles.trackDisabled]}
        >
          {isSet ? (
            <Animated.View
              style={[
                styles.fill,
                { backgroundColor: section.fill },
                { transform: [{ scaleX: fillScale }] },
              ]}
            />
          ) : null}
        </View>

        {isSet ? (
          <Animated.View
            pointerEvents="none"
            testID={`rating-thumb-${label.toLowerCase()}`}
            style={[
              styles.thumb,
              { backgroundColor: section.fill, borderColor: section.card },
              disabled && styles.thumbDisabled,
              { transform: [{ translateX: thumbShift }] },
            ]}
          />
        ) : null}
      </View>
    </Card>
  );
}

const ACCESSIBILITY_ACTIONS = [
  { name: 'increment', label: 'Increase' },
  { name: 'decrement', label: 'Decrease' },
] as const;

const styles = StyleSheet.create({
  card: {
    // The track's 44pt touch area already carries most of the bottom padding.
    paddingBottom: spacing.sm,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  anchor: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    flexShrink: 1,
    textAlign: 'right',
  },
  clear: {
    color: colors.textLabel,
    fontSize: wp(typography.fontSize.micro),
    letterSpacing: typography.letterSpacing.eyebrow,
    textTransform: 'uppercase',
  },
  clearPressed: {
    color: colors.textPrimary,
  },
  /**
   * 44pt of touch for an 8pt track. An absolute floor, not a proportional one:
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
    // A ring of the card's own colour, so the thumb reads as sitting on top.
    borderWidth: 2,
  },
  thumbDisabled: {
    opacity: 0.5,
  },
});
