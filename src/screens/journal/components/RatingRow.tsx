/**
 * RatingRow — a whole number from 1 to 10, as ten cells.
 *
 * Tap a cell to set it, or put a finger down and drag across to scrub. The
 * chosen cell is filled with the section's accent and the ones below it with a
 * tint of it, so the row reads as a level and not as one pick out of ten. The
 * number itself is above the row, where a finger never covers it.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * UNSET IS A REAL STATE
 * ══════════════════════════════════════════════════════════════════════════
 * The check-in is skippable, so a rating starts with NO value: ten empty cells
 * and a dash. Nothing is pre-filled, because that would put a number on screen
 * the user never gave. Clear appears once there is something to clear.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * A SCROLL IS NOT AN ANSWER
 * ══════════════════════════════════════════════════════════════════════════
 * Three of these are stacked on a scrolling page, so many scrolls start with a
 * finger on one. Touching down therefore records nothing. The gesture has to
 * declare itself first:
 *
 *  · lifted without moving      a tap: the cell under the finger is set;
 *  · moved mostly sideways      a drag: the value follows from here on, and
 *                               the page is told to hold still;
 *  · moved mostly up or down    a scroll: nothing is set, whatever happens next.
 *
 * React Native cannot stop a native ScrollView from scrolling on behalf of a
 * view inside it, so holding the page still is the parent's job, through
 * `onDragActiveChange`.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * ONE TICK PER CELL
 * ══════════════════════════════════════════════════════════════════════════
 * Every change of cell fires one selection tick, the light one Apple's own
 * pickers use. They are throttled: see MIN_TICK_INTERVAL_MS.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * NOT EVERYONE CAN DRAG
 * ══════════════════════════════════════════════════════════════════════════
 * To a screen reader the row is one `adjustable` control, so a swipe up or down
 * moves it one step and reads the value back. Ten separate buttons per rating
 * would be thirty stops on the way down the page.
 */
import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';
import {
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
  type AccessibilityActionEvent,
  type LayoutChangeEvent,
} from 'react-native';
import { Card } from '../../../components/Card';
import { createSelectionTicker } from '../../../haptics';
import {
  colors,
  radius,
  spacing,
  typography,
  useSection,
} from '../../../theme';
import { MIN_TOUCH_TARGET, hp, wp } from '../../../utils/proportions';

/** The scale, in one place. Every rating input in the journal uses it. */
export const RATING_MIN = 1;
export const RATING_MAX = 10;
const CELLS = Array.from(
  { length: RATING_MAX - RATING_MIN + 1 },
  (_, i) => RATING_MIN + i,
);

/** Between two cells, in points. */
export const CELL_GAP = 2;
/** How much of the accent the cells below the chosen one carry. */
export const LEVEL_OPACITY = 0.3;

/** How far a finger moves, in points, before a touch counts as a drag. */
const DRAG_SLOP = 4;

export type RatingRowProps = {
  label: string;
  value: number | null;
  /** Always a whole number in RATING_MIN..RATING_MAX. */
  onChange: (value: number) => void;
  /** Returns the rating to unset. Keeps the day legitimately skippable. */
  onClear: () => void;
  /** True while a drag owns the touch: the scrolling parent should hold still. */
  onDragActiveChange?: (active: boolean) => void;
  disabled?: boolean;
};

/**
 * The rating of the cell at `x` on a row `width` points wide. Past either end is
 * the end, and a gap belongs to the cell on its left.
 */
export function ratingAt(x: number, width: number): number {
  const pitch = (width + CELL_GAP) / CELLS.length;
  return Math.min(
    RATING_MAX,
    Math.max(RATING_MIN, RATING_MIN + Math.floor(x / pitch)),
  );
}

/** What the current touch has turned out to be. See the header. */
type Gesture = 'none' | 'undecided' | 'drag' | 'scroll';

export function RatingRow({
  label,
  value,
  onChange,
  onClear,
  onDragActiveChange,
  disabled = false,
}: RatingRowProps) {
  const section = useSection();
  const widthRef = useRef(0);
  const valueRef = useRef(value);
  const gestureRef = useRef<Gesture>('none');
  /** The touch-down position, relative to the row. */
  const startXRef = useRef(0);

  /**
   * One ticker per row, so three ratings on one screen keep separate throttles
   * and the first tick of each drag always lands.
   */
  const ticker = useRef(createSelectionTicker()).current;

  // The responder is created once, so it reads the current props from here.
  // Recreating it on each render would swap it out in the middle of a drag,
  // because every cell crossed re-renders this component.
  const latest = useRef({ disabled, onChange, onDragActiveChange });
  useLayoutEffect(() => {
    latest.current = { disabled, onChange, onDragActiveChange };
    if (gestureRef.current !== 'drag') {
      valueRef.current = value;
    }
  });

  const onRowLayout = useCallback((event: LayoutChangeEvent) => {
    widthRef.current = event.nativeEvent.layout.width;
  }, []);

  const [responder] = useState(() => {
    const moveTo = (x: number) => {
      if (widthRef.current <= 0) {
        return;
      }
      const next = ratingAt(x, widthRef.current);
      if (next !== valueRef.current) {
        valueRef.current = next;
        // The change and the tick are the same event, by construction.
        ticker.tick();
        latest.current.onChange(next);
      }
    };

    const finish = () => {
      const wasDrag = gestureRef.current === 'drag';
      gestureRef.current = 'none';
      ticker.end();
      if (wasDrag) {
        latest.current.onDragActiveChange?.(false);
      }
    };

    return PanResponder.create({
      onStartShouldSetPanResponder: () => !latest.current.disabled,
      onMoveShouldSetPanResponder: () => false,
      // A drag keeps the touch. Anything else may be handed to the page.
      onPanResponderTerminationRequest: () => gestureRef.current !== 'drag',
      onPanResponderGrant: event => {
        gestureRef.current = 'undecided';
        // Relative to the row, because the cells inside it take no touches.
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

  const onAccessibilityAction = (event: AccessibilityActionEvent) => {
    const { actionName } = event.nativeEvent;
    const delta =
      actionName === 'increment' ? 1 : actionName === 'decrement' ? -1 : 0;
    if (disabled || delta === 0) {
      return;
    }
    const from = valueRef.current;
    // An unset row enters at the floor and is swiped up from there, whichever
    // way the first swipe went: assuming a midpoint would put a number on
    // screen that the user never chose.
    const next =
      from === null
        ? RATING_MIN
        : Math.min(RATING_MAX, Math.max(RATING_MIN, from + delta));
    if (next !== from) {
      valueRef.current = next;
      onChange(next);
    }
  };

  const isSet = value !== null;

  return (
    <Card testID="rating-card" style={styles.card}>
      <View style={styles.head}>
        <View style={styles.naming}>
          <Text style={styles.label}>{label}</Text>
          {isSet ? (
            <Pressable
              onPress={onClear}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityLabel={`Clear ${label.toLowerCase()} rating`}
              // The word is ~14pt tall, so this makes it 46.
              hitSlop={{ top: 16, bottom: 16, left: 8, right: 16 }}
            >
              {({ pressed }) => (
                <Text style={[styles.caption, pressed && styles.pressed]}>
                  Clear
                </Text>
              )}
            </Pressable>
          ) : null}
        </View>
        {/* A dash is not a number: nothing here suggests a midpoint. */}
        <Text
          testID="rating-value"
          style={[styles.value, !isSet && styles.valueUnset]}
          maxFontSizeMultiplier={1.8}
        >
          {isSet ? String(value) : '—'}
        </Text>
      </View>

      <View style={styles.poles}>
        <Text style={styles.caption}>Low</Text>
        <Text style={styles.caption}>High</Text>
      </View>

      <View
        {...responder.panHandlers}
        onLayout={onRowLayout}
        collapsable={false}
        style={[styles.cells, disabled && styles.cellsDisabled]}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityHint="From low to high"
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
        {CELLS.map(rating => (
          <View
            key={rating}
            testID="rating-cell"
            pointerEvents="none"
            style={[
              styles.cell,
              isSet && rating <= value && { backgroundColor: section.fill },
              isSet && rating < value && styles.cellBelow,
            ]}
          />
        ))}
      </View>
    </Card>
  );
}

const ACCESSIBILITY_ACTIONS = [
  { name: 'increment', label: 'Increase' },
  { name: 'decrement', label: 'Decrease' },
] as const;

const styles = StyleSheet.create({
  /** 16 rather than a card's usual 20, which is what makes a cell ~31 wide. */
  card: {
    padding: wp(spacing.md),
  },
  head: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    columnGap: wp(spacing.md),
  },
  naming: {
    flexShrink: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: wp(spacing.sm),
  },
  label: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.body),
    fontWeight: typography.fontWeight.medium,
  },
  value: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.rating),
    fontWeight: typography.fontWeight.medium,
    letterSpacing: typography.letterSpacing.numeral,
    textAlign: 'right',
    ...typography.tabularNums,
  },
  valueUnset: {
    color: colors.textMuted,
  },
  poles: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: hp(spacing.sm),
  },
  caption: {
    color: colors.textLabel,
    fontSize: wp(typography.fontSize.caption),
  },
  pressed: {
    color: colors.textPrimary,
  },
  cells: {
    flexDirection: 'row',
    gap: CELL_GAP,
    height: MIN_TOUCH_TARGET,
  },
  cellsDisabled: {
    opacity: 0.5,
  },
  cell: {
    flex: 1,
    borderRadius: radius.xs,
    backgroundColor: colors.track,
  },
  cellBelow: {
    opacity: LEVEL_OPACITY,
  },
});
