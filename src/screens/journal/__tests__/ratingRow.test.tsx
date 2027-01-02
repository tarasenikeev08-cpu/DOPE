/**
 * The rating row: ten cells, one whole number.
 *
 * The pure mapping is tested directly; the component is tested through the
 * handlers it actually installs, because react-test-renderer has no layout and
 * cannot deliver a real gesture.
 */
import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import {
  CELL_GAP,
  LEVEL_OPACITY,
  RATING_MAX,
  RATING_MIN,
  RatingRow,
  ratingAt,
} from '../components/RatingRow';
import {
  SectionProvider,
  colors,
  sections,
  spacing,
  typography,
} from '../../../theme';
import { MIN_TOUCH_TARGET } from '../../../utils/proportions';
import { NativeModules, StyleSheet } from 'react-native';
import {
  __resetHapticsForTest,
  __setReduceMotionForTest,
} from '../../../haptics/haptics';

type Instance = ReactTestRenderer.ReactTestInstance;

const flatten = (style: unknown): Record<string, unknown> =>
  Object.assign({}, ...[style].flat(Infinity).filter(Boolean));

function render(props: Partial<React.ComponentProps<typeof RatingRow>> = {}) {
  const onChange = jest.fn();
  const onClear = jest.fn();
  let tree!: ReactTestRenderer.ReactTestRenderer;
  act(() => {
    tree = ReactTestRenderer.create(
      <RatingRow
        label="Focus"
        value={null}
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
 * centroid and distance, so the history has to be well-formed, including the
 * position before this event.
 */
type Point = { x: number; y?: number };
let clock = 0;

function touchEvent(at: Point, from: Point = at) {
  clock += 16;
  const touch = {
    touchActive: true,
    startPageX: from.x,
    startPageY: from.y ?? 0,
    currentPageX: at.x,
    currentPageY: at.y ?? 0,
    previousPageX: from.x,
    previousPageY: from.y ?? 0,
    startTimeStamp: clock - 16,
    currentTimeStamp: clock,
    previousTimeStamp: clock - 16,
  };
  return {
    nativeEvent: {
      locationX: at.x,
      locationY: at.y ?? 0,
      pageX: at.x,
      pageY: at.y ?? 0,
      identifier: 1,
      timestamp: clock,
      touches: [
        {
          identifier: 1,
          pageX: at.x,
          pageY: at.y ?? 0,
          locationX: at.x,
          locationY: at.y ?? 0,
        },
      ],
      changedTouches: [],
      target: 1,
    },
    touchHistory: {
      touchBank: [undefined, touch],
      numberActiveTouches: 1,
      indexOfSingleActiveTouch: 1,
      mostRecentTimeStamp: clock,
    },
  };
}

/** The row on the 390pt phone: 16 of screen margin and 16 of card each side. */
const WIDTH = 326;
const PITCH = (WIDTH + CELL_GAP) / 10;
/** The middle of a cell. */
const xForValue = (value: number) =>
  (value - RATING_MIN) * PITCH + (PITCH - CELL_GAP) / 2;

async function layOut(tree: ReactTestRenderer.ReactTestRenderer) {
  await act(async () => {
    track(tree).props.onLayout({ nativeEvent: { layout: { width: WIDTH } } });
  });
}

/**
 * One gesture through the handlers the component installs: down at the first
 * point, through the rest, then `end`.
 */
async function gesture(
  tree: ReactTestRenderer.ReactTestRenderer,
  points: Point[],
  end: 'lift' | 'stolen' | 'held' = 'lift',
) {
  const [start, ...moves] = points;
  await act(async () => {
    track(tree).props.onStartShouldSetResponder?.(touchEvent(start));
    track(tree).props.onResponderGrant?.(touchEvent(start));
  });
  let last = start;
  for (const point of moves) {
    // Re-read every time: a parent re-renders the row as the value changes.
    const event = touchEvent(point, last);
    await act(async () => {
      track(tree).props.onResponderMove?.(event);
    });
    last = point;
  }
  if (end !== 'held') {
    await act(async () => {
      const event = touchEvent(last);
      if (end === 'lift') {
        track(tree).props.onResponderRelease?.(event);
      } else {
        track(tree).props.onResponderTerminate?.(event);
      }
    });
  }
}

/** Lays the row out and taps at `x` within it. */
async function touchAt(tree: ReactTestRenderer.ReactTestRenderer, x: number) {
  await layOut(tree);
  await gesture(tree, [{ x }]);
}

/** The ten cells, left to right, as they are drawn. */
const cells = (tree: ReactTestRenderer.ReactTestRenderer) =>
  tree.root
    .findAll(
      node =>
        typeof node.type === 'string' && node.props.testID === 'rating-cell',
    )
    .map(node => StyleSheet.flatten(node.props.style));

describe('the row', () => {
  it('is ten cells, 44 tall, 2 apart and about 31 wide', () => {
    const { tree } = render();
    expect(cells(tree)).toHaveLength(10);
    const row = flatten(track(tree).props.style);
    expect(row.gap).toBe(2);
    expect(row.height).toBe(MIN_TOUCH_TARGET);
    // What the card's own padding has to be for that.
    const card = tree.root.findAllByProps({ testID: 'rating-card' })[0];
    expect(StyleSheet.flatten(card.props.style).padding).toBeCloseTo(
      spacing.md * (750 / 390),
      0,
    );
    expect(Math.round(PITCH - CELL_GAP)).toBe(31);
  });

  it('fills the chosen cell and tints the ones below it', () => {
    let tree!: ReactTestRenderer.ReactTestRenderer;
    act(() => {
      tree = ReactTestRenderer.create(
        <SectionProvider section="journal">
          <RatingRow
            label="Mood"
            value={4}
            onChange={jest.fn()}
            onClear={jest.fn()}
          />
        </SectionProvider>,
      );
    });
    const { fill } = sections.journal;
    expect(
      cells(tree).map(({ backgroundColor, opacity = 1 }) => [
        backgroundColor,
        opacity,
      ]),
    ).toEqual([
      [fill, LEVEL_OPACITY],
      [fill, LEVEL_OPACITY],
      [fill, LEVEL_OPACITY],
      [fill, 1],
      ...Array(6).fill([colors.track, 1]),
    ]);
    expect(LEVEL_OPACITY).toBe(0.3);
    expect(colors.track).toBe('#2C2C2E');
  });

  it('says the value above the cells, and which end is which', () => {
    const { tree } = render({ value: 7 });
    const words = tree.root
      .findAll(node => (node.type as unknown) === 'Text')
      .map(node => node.props.children);
    expect(words).toEqual(['Focus', 'Clear', '7', 'Low', 'High']);
    const value = tree.root.findAllByProps({ testID: 'rating-value' })[0];
    expect(StyleSheet.flatten(value.props.style).textAlign).toBe('right');
    expect(typography.fontSize.rating).toBe(34);
  });
});

describe('which cell a touch is on', () => {
  it('is the one under the finger, all the way across it', () => {
    for (let rating = RATING_MIN; rating <= RATING_MAX; rating += 1) {
      const left = (rating - RATING_MIN) * PITCH;
      for (const x of [left + 0.1, xForValue(rating), left + PITCH - 2.1]) {
        expect(ratingAt(x, WIDTH)).toBe(rating);
      }
    }
  });

  it('never leaves the scale, however far the finger goes', () => {
    expect(ratingAt(-500, WIDTH)).toBe(RATING_MIN);
    expect(ratingAt(0, WIDTH)).toBe(RATING_MIN);
    expect(ratingAt(WIDTH, WIDTH)).toBe(RATING_MAX);
    expect(ratingAt(5000, WIDTH)).toBe(RATING_MAX);
  });
});

describe('unset is a real state', () => {
  it('reports "Not rated" rather than parking on a default', () => {
    const { tree } = render({ value: null });
    const value = track(tree).props.accessibilityValue;
    expect(value.text).toBe('Not rated');
    expect(value.now).toBeUndefined();
  });

  it('lights no cell until there is a value', () => {
    const { tree } = render({ value: null });
    for (const cell of cells(tree)) {
      expect(cell.backgroundColor).toBe(colors.track);
    }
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

describe('a touch on the row', () => {
  it('sets a value from unset in one tap', () => {
    const { tree, onChange } = render({ value: null });
    return touchAt(tree, 0).then(() => {
      expect(onChange).toHaveBeenCalledWith(RATING_MIN);
      expect(onChange).toHaveBeenCalledTimes(1);
    });
  });

  it('sets the cell that was tapped', async () => {
    const { tree, onChange } = render({ value: null });
    await touchAt(tree, xForValue(RATING_MAX));
    expect(onChange).toHaveBeenCalledWith(RATING_MAX);
  });

  it('says nothing while the finger stays inside one cell', async () => {
    const { tree, onChange } = render({ value: 6 });
    await layOut(tree);
    const atSix = xForValue(6);
    await gesture(tree, [{ x: atSix }, { x: atSix + 8 }, { x: atSix - 8 }]);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('ignores a touch before the row has been laid out', async () => {
    // Width 0 would divide by zero and report NaN into the form.
    const { tree, onChange } = render({ value: null });
    await gesture(tree, [{ x: 10 }]);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('does not respond at all while disabled', () => {
    const { tree } = render({ value: 4, disabled: true });
    expect(track(tree).props.onStartShouldSetResponder?.()).toBeFalsy();
  });
});

it('lets no cell take the touch', () => {
  // React Native measures a touch from the corner of whichever view it hit, so
  // a cell that took it would read as the first one.
  const { tree } = render({ value: 8 });
  const host = tree.root.findAll(
    node =>
      typeof node.type === 'string' &&
      node.props.accessibilityRole === 'adjustable',
  )[0];
  for (const child of host.children as Instance[]) {
    expect(child.props.pointerEvents).toBe('none');
  }
});

describe('a scroll is not an answer', () => {
  it('records nothing when a scroll starts on the row', async () => {
    for (const end of ['lift', 'stolen'] as const) {
      const { tree, onChange } = render({ value: null });
      await layOut(tree);
      await gesture(
        tree,
        [{ x: 200 }, { x: 201, y: 12 }, { x: 260, y: 90 }],
        end,
      );
      expect(onChange).not.toHaveBeenCalled();
    }
  });

  it('records nothing when the page takes the touch before it moves', async () => {
    const { tree, onChange } = render({ value: null });
    await layOut(tree);
    await gesture(tree, [{ x: 200 }], 'stolen');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('says nothing on touch-down alone', async () => {
    const { tree, onChange } = render({ value: null });
    await layOut(tree);
    await gesture(tree, [{ x: 200 }], 'held');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('follows a sideways drag, including one that later drifts', async () => {
    const { tree, onChange } = render({ value: null });
    await layOut(tree);
    await gesture(tree, [
      { x: xForValue(2) },
      { x: xForValue(4), y: 3 },
      { x: xForValue(7), y: 80 },
    ]);
    expect(onChange.mock.calls).toEqual([[4], [7]]);
  });

  it('holds the page still for the length of a drag, and only a drag', async () => {
    const onDragActiveChange = jest.fn();
    const { tree } = render({ value: 5, onDragActiveChange });
    await layOut(tree);

    await gesture(tree, [{ x: 150 }]);
    await gesture(tree, [{ x: 150 }, { x: 150, y: 40 }]);
    expect(onDragActiveChange).not.toHaveBeenCalled();

    for (const end of ['lift', 'stolen'] as const) {
      onDragActiveChange.mockClear();
      await gesture(tree, [{ x: 150 }, { x: 170 }, { x: 200 }], end);
      expect(onDragActiveChange.mock.calls).toEqual([[true], [false]]);
    }
  });

  it('gives up the touch when asked, unless it is being dragged', async () => {
    const { tree } = render({ value: 5 });
    await layOut(tree);
    const mayTake = () =>
      track(tree).props.onResponderTerminationRequest(touchEvent({ x: 0 }));
    await gesture(tree, [{ x: 150 }], 'held');
    expect(mayTake()).toBe(true);
    await gesture(tree, [{ x: 150 }, { x: 180 }], 'held');
    expect(mayTake()).toBe(false);
  });
});

describe('re-rendering during a drag', () => {
  it('keeps one responder and calls the newest onChange', async () => {
    const first = jest.fn();
    const second = jest.fn();
    const { tree } = render({ value: 5, onChange: first });
    await layOut(tree);
    const before = track(tree).props.onResponderMove;
    act(() => {
      tree.update(
        <RatingRow
          label="Focus"
          value={5}
          onChange={second}
          onClear={jest.fn()}
        />,
      );
    });
    expect(track(tree).props.onResponderMove).toBe(before);
    await gesture(tree, [{ x: xForValue(8) }]);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith(8);
  });

  it('steps from the newest value when it changes from outside', () => {
    const onChange = jest.fn();
    const { tree } = render({ value: 2 });
    act(() => {
      tree.update(
        <RatingRow
          label="Focus"
          value={8}
          onChange={onChange}
          onClear={jest.fn()}
        />,
      );
    });
    act(() => {
      track(tree).props.onAccessibilityAction({
        nativeEvent: { actionName: 'increment' },
      });
    });
    expect(onChange).toHaveBeenCalledWith(9);
  });

  it('does not tick or report again for a value it already has', async () => {
    // A controlled parent can hand back the old value for a frame.
    const { tree, onChange } = render({ value: null });
    await layOut(tree);
    await gesture(tree, [{ x: xForValue(3) }, { x: xForValue(6) }], 'held');
    expect(onChange.mock.calls).toEqual([[6]]);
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

  it('reads the value back, with the scale, and says which way it runs', () => {
    const { tree } = render({ value: 7 });
    const node = track(tree);
    expect(node.props.accessibilityValue).toEqual({
      min: RATING_MIN,
      max: RATING_MAX,
      now: 7,
      text: `7 of ${RATING_MAX}`,
    });
    expect(node.props.accessibilityLabel).toBe('Focus');
    expect(node.props.accessibilityHint).toBe('From low to high');
  });
});

describe('the touch target', () => {
  it('gives Clear a hit area past 44pt without adding a row', () => {
    const { tree } = render({ value: 4 });
    const clear = tree.root.findAll(
      node => node.props?.accessibilityLabel === 'Clear focus rating',
      { deep: true },
    )[0];
    const slop = clear.props.hitSlop;
    // The label's own line plus the slop has to clear the minimum vertically.
    const line = Math.floor(typography.fontSize.caption * 1.19);
    expect(slop.top + slop.bottom + line).toBeGreaterThanOrEqual(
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
      finish: () => ticks.push('finish'),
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
    await touchAt(tree, 0);
    expect(ticks[0]).toBe('prepare');
  });

  it('ticks when the value changes', async () => {
    const { tree, onChange } = render({ value: null });
    await touchAt(tree, xForValue(RATING_MAX));
    expect(onChange).toHaveBeenCalledWith(RATING_MAX);
    expect(ticks).toContain('tick');
  });

  it('stays silent while the finger is inside one cell', async () => {
    // The tick marks a boundary going past. No boundary, no tick — which is
    // also what stops a slow drag buzzing continuously.
    const { tree } = render({ value: 6 });
    await layOut(tree);
    const atSix = xForValue(6);
    await gesture(tree, [{ x: atSix }, { x: atSix + 8 }, { x: atSix - 8 }]);
    expect(ticks.filter(t => t === 'tick')).toHaveLength(0);
  });

  it('fires nothing when Reduce Motion is on', async () => {
    __setReduceMotionForTest(true);
    const { tree, onChange } = render({ value: null });
    await touchAt(tree, xForValue(RATING_MAX));
    // The value still changes — only the feedback is suppressed.
    expect(onChange).toHaveBeenCalledWith(RATING_MAX);
    expect(ticks.filter(t => t !== 'finish')).toEqual([]);
  });

  it('still works with no haptics bridge in the build', async () => {
    // The Xcode step is manual, so "not added to the target yet" has to be a
    // state the row lives in rather than crashes in.
    delete (NativeModules as Record<string, unknown>).HapticsBridge;
    const { tree, onChange } = render({ value: null });
    await touchAt(tree, xForValue(RATING_MAX));
    expect(onChange).toHaveBeenCalledWith(RATING_MAX);
  });

  it('ticks once for every cell crossed, and not for the one it started on', async () => {
    jest.spyOn(Date, 'now').mockImplementation(() => (clock += 100));
    const { tree } = render({ value: 3 });
    await layOut(tree);
    await gesture(tree, [
      { x: xForValue(3) },
      { x: xForValue(3) + 6 },
      { x: xForValue(4) },
      { x: xForValue(5) },
      { x: xForValue(6) },
    ]);
    expect(ticks.filter(t => t === 'tick')).toHaveLength(3);
    jest.restoreAllMocks();
  });

  it('lets the engine spin down when the gesture ends', async () => {
    const { tree } = render({ value: 4 });
    await touchAt(tree, 150);
    expect(ticks).toContain('finish');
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
