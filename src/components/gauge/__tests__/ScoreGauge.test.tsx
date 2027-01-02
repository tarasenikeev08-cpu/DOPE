/**
 * What the gauge draws in each of its three states, and how the last one
 * arrives. It is one number in all of them: never a range.
 */
import React from 'react';
import { StyleSheet } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { colors, motion } from '../../../theme';
import {
  __resetReduceMotionForTest,
  __setReduceMotionForTest,
} from '../../../utils/reduceMotion';
import { ScoreGauge, type GaugeReading } from '../ScoreGauge';

type Tree = ReactTestRenderer.ReactTestRenderer;
type Props = Record<string, unknown> & { style?: unknown };

const settled = (score: number): GaugeReading => ({ state: 'settled', score });
const calibrating = (score: number): GaugeReading => ({
  state: 'calibrating',
  score,
});

let tree: Tree;
function render(element: React.ReactElement) {
  act(() => {
    tree = ReactTestRenderer.create(element);
  });
}
/** Props of the outermost node with a testID, or null when it is not drawn. */
const find = (testID: string): Props | null =>
  (tree.root.findAllByProps({ testID })[0]?.props as Props | undefined) ?? null;
const all = (testID: string): Props[] => {
  const nodes = tree.root.findAllByProps({ testID });
  const type = nodes[0]?.type;
  return nodes
    .filter(node => node.type === type)
    .map(node => node.props as Props);
};
const style = (testID: string) =>
  StyleSheet.flatten(find(testID)?.style as object) as Record<string, unknown>;
const text = (testID: string) => String(find(testID)?.children ?? '');

afterEach(() => {
  act(() => tree.unmount());
  __resetReduceMotionForTest();
  jest.useRealTimers();
});

describe('with no data', () => {
  it('is the full-size track, no arc, and -- where the number goes', () => {
    render(<ScoreGauge reading={{ state: 'none' }} />);
    expect(find('gauge-track')?.stroke).toBe(colors.gaugeTrack);
    expect(find('gauge-arc')).toBeNull();
    expect(find('gauge-glow')).toBeNull();
    expect(text('hero-numeral')).toBe('--');
    expect(style('hero-numeral').color).toBe(colors.textMuted);
    expect(find('gauge-word')).toBeNull();
  });
});

describe('calibrating', () => {
  it('is an unlit grey arc to the score and the number in the same grey', () => {
    render(<ScoreGauge reading={calibrating(47)} />);
    expect(find('gauge-arc')?.stroke).toBe(colors.textSecondary);
    expect(find('gauge-glow')).toBeNull();
    expect(find('gauge-core')).toBeNull();
    expect(text('hero-numeral')).toBe('47');
    expect(style('hero-numeral').color).toBe(colors.textSecondary);
    expect(find('gauge-word')).toBeNull();
  });
});

describe('settled', () => {
  it('is the accent arc, the number, and HOLDING in neutral ink', () => {
    render(<ScoreGauge reading={settled(72)} />);
    expect(find('gauge-arc')?.stroke).toBe(colors.scoreArc);
    expect(text('hero-numeral')).toBe('72');
    expect(style('hero-numeral').color).toBe(colors.scoreNumeral);
    expect(text('gauge-word')).toBe('HOLDING');
    expect(style('gauge-word').color).toBe(colors.textLabel);
  });

  it('gives off more light the higher the score', () => {
    const light = (score: number) => {
      render(<ScoreGauge reading={settled(score)} />);
      const glow = all('gauge-glow').reduce(
        (sum, layer) => sum + Number(layer.strokeOpacity),
        0,
      );
      return { glow, core: Number(find('gauge-core')?.strokeOpacity) };
    };
    const [poor, fair, good] = [35, 60, 85].map(light);
    expect(fair.glow).toBeGreaterThan(poor.glow * 1.5);
    expect(good.glow).toBeGreaterThan(fair.glow * 1.5);
    expect(good.core).toBeGreaterThan(fair.core);
  });

  it('never dims the arc itself, whatever the score', () => {
    for (const score of [3, 50, 100]) {
      render(<ScoreGauge reading={settled(score)} />);
      expect(find('gauge-arc')?.stroke).toBe(colors.scoreArc);
      expect(find('gauge-arc')?.strokeOpacity ?? 1).toBe(1);
    }
  });
});

it('sets the number at the same size and place in every state', () => {
  const placed = (
    [{ state: 'none' }, calibrating(47), settled(47)] as GaugeReading[]
  ).map(reading => {
    render(<ScoreGauge reading={reading} />);
    const { top, fontSize, height } = style('hero-numeral');
    return { top, fontSize, height };
  });
  expect(placed[1]).toEqual(placed[0]);
  expect(placed[2]).toEqual(placed[0]);
});

it('draws the same arc for the same score, grey or lit', () => {
  render(<ScoreGauge reading={calibrating(63)} />);
  const grey = find('gauge-arc')?.d;
  render(<ScoreGauge reading={settled(63)} />);
  expect(find('gauge-arc')?.d).toBe(grey);
});

describe('the day calibration ends', () => {
  it('goes from grey to the accent in 600ms, on a still arc', () => {
    expect(motion.calibratedMs).toBe(600);
    jest.useFakeTimers();
    __setReduceMotionForTest(false);
    render(<ScoreGauge reading={settled(72)} justSettled />);

    // The first frame is still the state it came from.
    expect(find('gauge-arc')?.stroke).toBe(colors.scoreProvisional);
    expect(style('hero-numeral').color).toBe(colors.scoreProvisional);
    expect(find('gauge-glow')).toBeNull();
    const start = find('gauge-arc')?.d;

    act(() => {
      jest.advanceTimersByTime(300);
    });
    expect([colors.scoreProvisional, colors.scoreArc]).not.toContain(
      find('gauge-arc')?.stroke,
    );

    act(() => {
      jest.advanceTimersByTime(400);
    });
    expect(find('gauge-arc')?.stroke).toBe(colors.scoreArc);
    expect(find('gauge-arc')?.d).toBe(start);
    expect(style('hero-numeral').color).toBe(colors.scoreNumeral);
    expect(style('gauge-word').opacity).toBe(1);
  });

  it('does not play again when the score changes later that day', () => {
    jest.useFakeTimers();
    __setReduceMotionForTest(false);
    render(<ScoreGauge reading={settled(72)} justSettled />);
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    act(() => tree.update(<ScoreGauge reading={settled(74)} justSettled />));
    expect(find('gauge-arc')?.stroke).toBe(colors.scoreArc);
  });

  it('never animates back to grey', () => {
    jest.useFakeTimers();
    __setReduceMotionForTest(false);
    render(<ScoreGauge reading={settled(72)} />);
    act(() => tree.update(<ScoreGauge reading={calibrating(60)} />));
    expect(find('gauge-arc')?.stroke).toBe(colors.scoreProvisional);
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(find('gauge-arc')?.stroke).toBe(colors.scoreProvisional);
  });

  it('goes straight to the answer under Reduce Motion', () => {
    __setReduceMotionForTest(true);
    render(<ScoreGauge reading={settled(72)} justSettled />);
    expect(find('gauge-arc')?.stroke).toBe(colors.scoreArc);
  });
});
