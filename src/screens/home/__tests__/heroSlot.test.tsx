/**
 * The hero's numeral slot holds its height across both states.
 *
 * Both are set at 98pt, but the range is one line that may shrink to fit. If
 * each sized its own box, everything below the hero would jump at the exact
 * moment the range closes into one number.
 */
import React from 'react';
import { View } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { FocusScoreHero } from '../components/FocusScoreHero';
import { emptyHomeViewModel } from '../useHomeData';
import type { HomeFocusScore } from '../homeViewModel';
import { wp } from '../../../utils/proportions';
import { typography } from '../../../theme';

const base = emptyHomeViewModel().focus;

const settled: HomeFocusScore = {
  ...base,
  score: 74,
  rangeLabel: 'Focus index · of 100',
  footnote: null,
  isWarmingUp: false,
  daysOfData: 12,
  scoreRange: null,
};

const settling: HomeFocusScore = {
  ...base,
  score: 54,
  rangeLabel: '1 day of data',
  footnote: 'Reads as one number after about a week.',
  isWarmingUp: true,
  daysOfData: 1,
  scoreRange: { low: 54, high: 81 },
};

const flatten = (style: unknown): Record<string, unknown> =>
  Object.assign({}, ...[style].flat(Infinity).filter(Boolean));

function slotStyle(focus: HomeFocusScore): Record<string, unknown> {
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(<FocusScoreHero focus={focus} />);
  });
  const slot = tree.root
    .findAllByType(View)
    .map(node => flatten(node.props.style))
    .find(
      style =>
        style.minHeight !== undefined && style.justifyContent === 'flex-end',
    );
  if (!slot) {
    throw new Error('no reserved numeral slot found');
  }
  return slot;
}

describe('the hero numeral slot', () => {
  const EXPECTED = wp(typography.fontSize.hero) * 1.02;

  it('reserves the settled numeral height in BOTH states', () => {
    expect(slotStyle(settled).minHeight).toBeCloseTo(EXPECTED, 5);
    expect(slotStyle(settling).minHeight).toBeCloseTo(EXPECTED, 5);
  });

  it('reserves it with minHeight, so large type can still grow it', () => {
    // A fixed height would clip a 1.3x numeral rather than letting the pane
    // grow and the page scroll.
    expect(slotStyle(settled).height).toBeUndefined();
  });

  it('bottom-aligns, so the baseline does not move when the range collapses', () => {
    expect(slotStyle(settling).justifyContent).toBe('flex-end');
  });

  it('sets both states at the same size, and lets only the range shrink', () => {
    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<FocusScoreHero focus={settling} />);
    });
    const range = tree.root.findAllByProps({ testID: 'hero-range' })[0];
    expect(flatten(range.props.style).fontSize).toBe(
      wp(typography.fontSize.hero),
    );
    expect(range.props.numberOfLines).toBe(1);
    expect(range.props.adjustsFontSizeToFit).toBe(true);
  });

  it('shows a range while settling and one numeral once settled', () => {
    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<FocusScoreHero focus={settling} />);
    });
    expect(
      tree.root.findAllByProps({ testID: 'hero-range' }).length,
    ).toBeGreaterThan(0);

    act(() => {
      tree.update(<FocusScoreHero focus={settled} />);
    });
    expect(tree.root.findAllByProps({ testID: 'hero-range' })).toHaveLength(0);
    expect(
      tree.root.findAllByProps({ testID: 'hero-numeral' }).length,
    ).toBeGreaterThan(0);
  });
});
