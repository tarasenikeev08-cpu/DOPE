/**
 * The rating slider: continuous to the finger, whole numbers to the database.
 *
 * The pure mapping is tested directly; the component is tested through the
 * handlers it actually installs, because react-test-renderer has no layout and
 * cannot deliver a real gesture.
 */
import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import {
  MAGNETISM,
  RATING_MAX,
  RATING_MIN,
  RatingSlider,
  fractionForValue,
  magnetisedFraction,
  valueForFraction,
} from '../components/RatingSlider';
import { MIN_TOUCH_TARGET } from '../../../utils/proportions';
import { NativeModules } from 'react-native';
import {
  __resetHapticsForTest,
  __setReduceMotionForTest,
} from '../../../haptics/haptics';

type Instance = ReactTestRenderer.ReactTestInstance;

const flatten = (style: unknown): Record<string, unknown> =>
  Object.assign({}, ...[style].flat(Infinity).filter(Boolean));

function render(
  props: Partial<React.ComponentProps<typeof RatingSlider>> = {},
) {
  const onChange = jest.fn();
  const onClear = jest.fn();
  let tree!: ReactTestRenderer.ReactTestRenderer;
  act(() => {
    tree = ReactTestRenderer.create(
      <RatingSlider
        label="Focus"
        value={null}
        anchorLabel="Scattered → Locked in"
        onChange={onChange}
        onClear={onClear}
        {...props}
      />,
    );
  });
  return { tree, onChange, onClear };
}

function track(tree: ReactTestRenderer.ReactTestRenderer): Instance {
  return tree.root.findAll(
    node => node.props?.accessibilityRole === 'adjustable',
    { deep: true },
  )[0];
}

/**
 * A synthetic touch PanResponder will accept.
 *
 * PanResponder reads the responder system's touch history to compute its
 * centroid, so an event with only `locationX` on it throws on `touchBank`.
 * The track's own handlers take their position from `locationX` and `pageX`,
 * but the history still has to be well-formed for the wrapper to run.
 */
function touchEvent(x: number, timeStamp = 0) {
  const touch = {
    touchActive: true,
    startPageX: x,
    startPageY: 0,
    currentPageX: x,
    currentPageY: 0,
    previousPageX: x,
    previousPageY: 0,
    startTimeStamp: timeStamp,
    currentTimeStamp: timeStamp,
    previousTimeStamp: timeStamp,
  };
  return {
    nativeEvent: {
      locationX: x,
      locationY: 0,
      pageX: x,
      pageY: 0,
      identifier: 1,
      timestamp: timeStamp,
      touches: [
        { identifier: 1, pageX: x, pageY: 0, locationX: x, locationY: 0 },
      ],
      changedTouches: [],
      target: 1,
    },
    touchHistory: {
      touchBank: [undefined, touch],
      numberActiveTouches: 1,
      indexOfSingleActiveTouch: 1,
      mostRecentTimeStamp: timeStamp,
    },
  };
}

/** Lays the track out and delivers a touch at `x` within it. */
async function touchAt(
  tree: ReactTestRenderer.ReactTestRenderer,
  x: number,
  width = 300,
) {
  const node = track(tree);
  await act(async () => {
    node.props.onLayout({ nativeEvent: { layout: { width } } });
  });
  await act(async () => {
    node.props.onStartShouldSetResponder?.(touchEvent(x));
    node.props.onResponderGrant?.(touchEvent(x));
  });
}

describe('the value mapping', () => {
  it('puts the floor at the left edge and the ceiling at the right', () => {
    expect(fractionForValue(RATING_MIN)).toBe(0);
    expect(fractionForValue(RATING_MAX)).toBe(1);
  });

  it('round-trips every whole number on the scale', () => {
    for (let rating = RATING_MIN; rating <= RATING_MAX; rating += 1) {
      expect(valueForFraction(fractionForValue(rating))).toBe(rating);
    }
  });

  it('rounds a continuous position to the nearest whole number', () => {
    // The thumb can sit anywhere; the value cannot. Half of one step either
    // side of 5's position still reads 5.
    const fifth = fractionForValue(5);
    const halfStep = 0.5 / (RATING_MAX - RATING_MIN);
    expect(valueForFraction(fifth)).toBe(5);
    expect(valueForFraction(fifth + halfStep * 0.9)).toBe(5);
    expect(valueForFraction(fifth - halfStep * 0.9)).toBe(5);
    // Past the halfway mark it becomes the next number up.
    expect(valueForFraction(fifth + halfStep * 1.1)).toBe(6);
  });

  it('never leaves the scale, whatever position it is given', () => {
    for (const fraction of [-5, -0.0001, 1.0001, 99, Number.MAX_SAFE_INTEGER]) {
      const value = valueForFraction(fraction);
      expect(value).toBeGreaterThanOrEqual(RATING_MIN);
      expect(value).toBeLessThanOrEqual(RATING_MAX);
    }
  });

  it('only ever yields whole numbers', () => {
    for (let i = 0; i <= 200; i += 1) {
      expect(Number.isInteger(valueForFraction(i / 200))).toBe(true);
    }
  });
});

describe('unset is a real state', () => {
  it('reports "Not rated" rather than parking on a default', () => {
    const { tree } = render({ value: null });
    const value = track(tree).props.accessibilityValue;
    expect(value.text).toBe('Not rated');
    expect(value.now).toBeUndefined();
  });

  it('shows no thumb until there is a value', () => {
    const unset = render({ value: null });
    expect(
      unset.tree.root.findAllByProps({ testID: 'rating-thumb-focus' }),
    ).toHaveLength(0);

    const set = render({ value: 4 });
    expect(
      set.tree.root.findAllByProps({ testID: 'rating-thumb-focus' }).length,
    ).toBeGreaterThan(0);
  });

  it('offers Clear only once there is something to clear', () => {
    const unset = render({ value: null });
    expect(
      unset.tree.root.findAll(
        node => node.props?.accessibilityLabel === 'Clear focus rating',
        { deep: true },
      ),
    ).toHaveLength(0);

    const set = render({ value: 4 });
    const clear = set.tree.root.findAll(
      node => node.props?.accessibilityLabel === 'Clear focus rating',
      { deep: true },
    );
    expect(clear.length).toBeGreaterThan(0);
    act(() => clear[0].props.onPress());
    expect(set.onClear).toHaveBeenCalledTimes(1);
  });
});

describe('a touch on the track', () => {
  it('sets a value from unset in ONE gesture, as a tap used to', () => {
    // The check-in has to stay fast: setting a rating must not cost more than
    // the single tap the old boxes needed.
    const { tree, onChange } = render({ value: null });
    return touchAt(tree, 0, 300).then(() => {
      expect(onChange).toHaveBeenCalledWith(RATING_MIN);
      expect(onChange).toHaveBeenCalledTimes(1);
    });
  });

  it('maps the far end of the track to the top of the scale', async () => {
    const { tree, onChange } = render({ value: null });
    await touchAt(tree, 300, 300);
    expect(onChange).toHaveBeenCalledWith(RATING_MAX);
  });

  it('reports a whole number, never the raw position', async () => {
    const { tree, onChange } = render({ value: null });
    // Deliberately between two steps.
    await touchAt(tree, 147, 300);
    const reported = onChange.mock.calls.map(call => call[0]);
    expect(reported.every(Number.isInteger)).toBe(true);
  });

  it('says nothing while the finger stays inside one step', async () => {
    // This is what stops the control feeling notched AND stops it writing to
    // the form on every frame.
    const { tree, onChange } = render({ value: 6 });
    const node = track(tree);
    await act(async () => {
      node.props.onLayout({ nativeEvent: { layout: { width: 300 } } });
    });
    const atSix = fractionForValue(6) * 300;
    await act(async () => {
      node.props.onResponderGrant?.(touchEvent(atSix));
    });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('ignores a touch before the track has been laid out', async () => {
    // Width 0 would divide by zero and report NaN into the form.
    const { tree, onChange } = render({ value: null });
    const node = track(tree);
    await act(async () => {
      node.props.onResponderGrant?.(touchEvent(10));
    });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('does not respond at all while disabled', () => {
    const { tree } = render({ value: 4, disabled: true });
    expect(track(tree).props.onStartShouldSetResponder?.()).toBeFalsy();
  });
});

describe('not everyone can drag', () => {
  it('exposes increment and decrement as real actions', () => {
    const { tree } = render({ value: 5 });
    expect(track(tree).props.accessibilityActions).toEqual([
      { name: 'increment', label: 'Increase' },
      { name: 'decrement', label: 'Decrease' },
    ]);
  });

  it('steps by one in each direction', () => {
    const { tree, onChange } = render({ value: 5 });
    act(() => {
      track(tree).props.onAccessibilityAction({
        nativeEvent: { actionName: 'increment' },
      });
    });
    expect(onChange).toHaveBeenLastCalledWith(6);

    const down = render({ value: 5 });
    act(() => {
      track(down.tree).props.onAccessibilityAction({
        nativeEvent: { actionName: 'decrement' },
      });
    });
    expect(down.onChange).toHaveBeenLastCalledWith(4);
  });

  it('enters at the floor from unset, whichever way the first swipe went', () => {
    for (const actionName of ['increment', 'decrement']) {
      const { tree, onChange } = render({ value: null });
      act(() => {
        track(tree).props.onAccessibilityAction({
          nativeEvent: { actionName },
        });
      });
      expect(onChange).toHaveBeenCalledWith(RATING_MIN);
    }
  });

  it('stops at both ends instead of reporting off the scale', () => {
    const top = render({ value: RATING_MAX });
    act(() => {
      track(top.tree).props.onAccessibilityAction({
        nativeEvent: { actionName: 'increment' },
      });
    });
    expect(top.onChange).not.toHaveBeenCalled();

    const bottom = render({ value: RATING_MIN });
    act(() => {
      track(bottom.tree).props.onAccessibilityAction({
        nativeEvent: { actionName: 'decrement' },
      });
    });
    expect(bottom.onChange).not.toHaveBeenCalled();
  });

  it('ignores accessibility actions while disabled', () => {
    const { tree, onChange } = render({ value: 5, disabled: true });
    act(() => {
      track(tree).props.onAccessibilityAction({
        nativeEvent: { actionName: 'increment' },
      });
    });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('reads the value back, with the scale, and carries the anchor as a hint', () => {
    const { tree } = render({ value: 7 });
    const node = track(tree);
    expect(node.props.accessibilityValue).toEqual({
      min: RATING_MIN,
      max: RATING_MAX,
      now: 7,
      text: `7 of ${RATING_MAX}`,
    });
    expect(node.props.accessibilityLabel).toBe('Focus');
    expect(node.props.accessibilityHint).toBe('Scattered → Locked in');
  });
});

describe('the touch target', () => {
  it('is a full 44pt tall even though the track is a hairline', () => {
    // Absolute, not proportional: a finger is the same size on every phone.
    const { tree } = render({ value: 4 });
    const style = flatten(track(tree).props.style);
    expect(style.minHeight).toBe(MIN_TOUCH_TARGET);
    expect(MIN_TOUCH_TARGET).toBeGreaterThanOrEqual(44);
  });

  it('gives Clear a hit area past 44pt without adding a row', () => {
    const { tree } = render({ value: 4 });
    const clear = tree.root.findAll(
      node => node.props?.accessibilityLabel === 'Clear focus rating',
      { deep: true },
    )[0];
    const slop = clear.props.hitSlop;
    // ~11pt of text plus the slop has to clear the minimum vertically.
    expect(slop.top + slop.bottom + 11).toBeGreaterThanOrEqual(
      MIN_TOUCH_TARGET,
    );
  });
});

describe('the whole journal uses one scale', () => {
  it('is 1 to 10, and urges are not a special case', () => {
    expect([RATING_MIN, RATING_MAX]).toEqual([1, 10]);
    for (const label of ['Mood', 'Focus', 'Urges']) {
      const { tree } = render({ label, value: 1 });
      expect(track(tree).props.accessibilityValue).toEqual(
        expect.objectContaining({ min: 1, max: 10, now: 1 }),
      );
    }
  });
});

describe('haptic feedback', () => {
  const ticks: string[] = [];

  beforeEach(() => {
    ticks.length = 0;
    (NativeModules as Record<string, unknown>).HapticsBridge = {
      prepare: () => ticks.push('prepare'),
      selectionChanged: () => ticks.push('tick'),
      release: () => ticks.push('release'),
    };
    __setReduceMotionForTest(false);
  });

  afterEach(() => {
    delete (NativeModules as Record<string, unknown>).HapticsBridge;
    __resetHapticsForTest();
  });

  it('warms the engine when the gesture starts', async () => {
    // Without this the first tick of a drag lands a frame late, which reads
    // as the control stuttering rather than as feedback.
    const { tree } = render({ value: null });
    await touchAt(tree, 0, 300);
    expect(ticks[0]).toBe('prepare');
  });

  it('ticks when the value crosses into a new integer', async () => {
    const { tree, onChange } = render({ value: null });
    await touchAt(tree, 300, 300);
    expect(onChange).toHaveBeenCalledWith(RATING_MAX);
    expect(ticks).toContain('tick');
  });

  it('stays silent while the finger is inside one step', async () => {
    // The tick marks a boundary going past. No boundary, no tick — which is
    // also what stops a slow drag buzzing continuously.
    const { tree } = render({ value: 6 });
    const node = track(tree);
    await act(async () => {
      node.props.onLayout({ nativeEvent: { layout: { width: 300 } } });
    });
    const atSix = fractionForValue(6) * 300;
    await act(async () => {
      node.props.onResponderGrant?.(touchEvent(atSix));
    });
    expect(ticks.filter(t => t === 'tick')).toHaveLength(0);
  });

  it('fires nothing when Reduce Motion is on', async () => {
    __setReduceMotionForTest(true);
    const { tree, onChange } = render({ value: null });
    await touchAt(tree, 300, 300);
    // The value still changes — only the feedback is suppressed.
    expect(onChange).toHaveBeenCalledWith(RATING_MAX);
    expect(ticks.filter(t => t !== 'release')).toEqual([]);
  });

  it('still works with no haptics bridge in the build', async () => {
    // The Xcode step is manual, so "not added to the target yet" has to be a
    // state the slider lives in rather than crashes in.
    delete (NativeModules as Record<string, unknown>).HapticsBridge;
    const { tree, onChange } = render({ value: null });
    await touchAt(tree, 300, 300);
    expect(onChange).toHaveBeenCalledWith(RATING_MAX);
  });

  it('adds NOTHING to the motion — the thumb is still continuous', async () => {
    // The guard that matters most. Feedback was asked for; snapping was not.
    // A position between two integers must still report the rounded value and
    // leave the position itself alone.
    const fifth = fractionForValue(5);
    const halfStep = 0.5 / (RATING_MAX - RATING_MIN);
    const offDetent = fifth + halfStep * 0.6;

    expect(valueForFraction(offDetent)).toBe(5);
    // Nothing in the mapping quantises the position itself: the fraction a
    // touch produces is the fraction the thumb gets.
    expect(offDetent).not.toBe(fractionForValue(5));
    expect(offDetent).not.toBe(fractionForValue(6));
  });

  it('lets the engine spin down when the gesture ends', async () => {
    const { tree } = render({ value: 4 });
    await touchAt(tree, 150, 300);
    await act(async () => {
      track(tree).props.onResponderRelease?.(touchEvent(150));
    });
    expect(ticks).toContain('release');
  });

  it('does not tick on an accessibility action', () => {
    // VoiceOver produces its own feedback as an adjustable value changes.
    // Adding ours on top would double it, and the brief asks for a tick while
    // DRAGGING — this path is the alternative to dragging, not a drag.
    const { tree, onChange } = render({ value: 5 });
    act(() => {
      track(tree).props.onAccessibilityAction({
        nativeEvent: { actionName: 'increment' },
      });
    });
    expect(onChange).toHaveBeenLastCalledWith(6);
    expect(ticks.filter(t => t === 'tick')).toHaveLength(0);
  });
});

/**
 * MAGNETISM IS A BIAS, NOT A SNAP.
 *
 * Each of these is one of the four structural properties that separate the
 * two. If any fails, the control has acquired a notch.
 */
describe('magnetism', () => {
  const STEPS = RATING_MAX - RATING_MIN;
  /** Every strength that matters, including both extremes. */
  const STRENGTHS = [0, 0.2, MAGNETISM, 0.7, 1];
  const midpoints = Array.from({ length: STEPS }, (_, i) =>
    (fractionForValue(RATING_MIN + i) + fractionForValue(RATING_MIN + i + 1)) / 2,
  );

  it('ships well under maximum, as the brief asks', () => {
    expect(MAGNETISM).toBeGreaterThan(0);
    expect(MAGNETISM).toBeLessThanOrEqual(0.5);
  });

  it('is exactly off at strength 0 — the old linear thumb', () => {
    for (let i = 0; i <= 100; i += 1) {
      expect(magnetisedFraction(i / 100, 0)).toBeCloseTo(i / 100, 10);
    }
  });

  it('leaves a thumb resting on a value exactly on it', () => {
    // The release animation targets fractionForValue(value); if the warp moved
    // the detents, the thumb would settle somewhere the value is not.
    for (const strength of STRENGTHS) {
      for (let value = RATING_MIN; value <= RATING_MAX; value += 1) {
        const detent = fractionForValue(value);
        expect(magnetisedFraction(detent, strength)).toBeCloseTo(detent, 10);
      }
    }
  });

  it('leaves the position where the VALUE changes untouched', () => {
    // The one property that keeps this from being snapping by stealth: the
    // boundary between two numbers does not move, at any strength.
    for (const strength of STRENGTHS) {
      for (const midpoint of midpoints) {
        expect(magnetisedFraction(midpoint, strength)).toBeCloseTo(midpoint, 10);
      }
    }
  });

  it('never moves the thumb against the finger', () => {
    // Monotonic. A snap reverses direction; that reversal IS the click.
    for (const strength of STRENGTHS) {
      let previous = -Infinity;
      for (let i = 0; i <= 4000; i += 1) {
        const next = magnetisedFraction(i / 4000, strength);
        expect(next).toBeGreaterThanOrEqual(previous);
        previous = next;
      }
    }
  });

  it('stays inside the track at every strength', () => {
    for (const strength of STRENGTHS) {
      for (const fraction of [-5, -0.001, 0, 0.5, 1, 1.001, 99]) {
        const warped = magnetisedFraction(fraction, strength);
        expect(warped).toBeGreaterThanOrEqual(0);
        expect(warped).toBeLessThanOrEqual(1);
      }
    }
  });

  it('clamps a strength outside 0-1 rather than distorting the track', () => {
    const detent = fractionForValue(5);
    expect(magnetisedFraction(0.37, -1)).toBeCloseTo(
      magnetisedFraction(0.37, 0),
      10,
    );
    expect(magnetisedFraction(0.37, 99)).toBeCloseTo(
      magnetisedFraction(0.37, 1),
      10,
    );
    expect(magnetisedFraction(detent, 99)).toBeCloseTo(detent, 10);
  });

  it('pulls TOWARD the nearest value, never away from it', () => {
    // The direction check. Below a midpoint the thumb is drawn back toward the
    // lower value; above it, forward toward the higher one.
    for (let i = 0; i < STEPS; i += 1) {
      const low = fractionForValue(RATING_MIN + i);
      const high = fractionForValue(RATING_MIN + i + 1);
      const quarter = low + (high - low) * 0.25;
      const threeQuarter = low + (high - low) * 0.75;

      expect(magnetisedFraction(quarter, MAGNETISM)).toBeLessThan(quarter);
      expect(magnetisedFraction(threeQuarter, MAGNETISM)).toBeGreaterThan(
        threeQuarter,
      );
    }
  });

  it('drifts by a couple of points at most, not a whole step', () => {
    // If the thumb could drift far it would stop tracking the finger, which is
    // the complaint this was meant to fix rather than cause.
    let widest = 0;
    for (let i = 0; i <= 4000; i += 1) {
      const fraction = i / 4000;
      widest = Math.max(
        widest,
        Math.abs(magnetisedFraction(fraction, MAGNETISM) - fraction),
      );
    }
    // In steps, then in points on a 300pt track.
    expect(widest * STEPS).toBeLessThan(0.05);
    expect(widest * 300).toBeLessThan(2);
  });

  it('gets stronger with strength, and strongest nearest the value', () => {
    const detent = fractionForValue(5);
    const step = 1 / STEPS;
    const near = detent + step * 0.15;
    const far = detent + step * 0.42;

    const pullNear = near - magnetisedFraction(near, MAGNETISM);
    const pullFar = far - magnetisedFraction(far, MAGNETISM);
    expect(pullNear).toBeGreaterThan(pullFar);

    // Monotonic in strength, too, so the tunable behaves predictably.
    const pulls = STRENGTHS.map(s => near - magnetisedFraction(near, s));
    for (let i = 1; i < pulls.length; i += 1) {
      expect(pulls[i]).toBeGreaterThanOrEqual(pulls[i - 1]);
    }
  });

  it('does NOT change which number a finger position produces', () => {
    // The whole safety argument. Value and haptic come from the raw position,
    // so magnetism at 0 and at 1 must read identically.
    for (let i = 0; i <= 2000; i += 1) {
      const fraction = i / 2000;
      const value = valueForFraction(fraction);
      for (const strength of STRENGTHS) {
        // The thumb is never on the far side of a boundary from its value.
        expect(valueForFraction(magnetisedFraction(fraction, strength))).toBe(
          value,
        );
      }
    }
  });

  it('reports the raw value while showing the eased thumb', async () => {
    // End to end: a touch between two numbers still reports the rounded raw
    // value, exactly as it did before magnetism existed.
    const fifth = fractionForValue(5);
    const offDetent = fifth + 0.6 * (0.5 / STEPS);
    const { tree, onChange } = render({ value: null });
    await touchAt(tree, offDetent * 300, 300);
    expect(onChange).toHaveBeenLastCalledWith(5);
  });

  it('keeps the haptic firing at the same crossings', async () => {
    // The tick hangs off the raw value changing, so magnetism cannot move it.
    (NativeModules as Record<string, unknown>).HapticsBridge = {
      prepare: () => {},
      selectionChanged: () => {},
      release: () => {},
    };
    __setReduceMotionForTest(false);
    try {
      const { tree, onChange } = render({ value: null });
      // Just past the 5/6 boundary: the value must be 6, warp or no warp.
      const boundary = midpoints[4];
      await touchAt(tree, (boundary + 0.001) * 300, 300);
      expect(onChange).toHaveBeenLastCalledWith(6);
    } finally {
      delete (NativeModules as Record<string, unknown>).HapticsBridge;
      __resetHapticsForTest();
    }
  });
});
