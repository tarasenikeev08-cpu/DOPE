/**
 * What the gauge draws in each state, and how one becomes the other.
 *
 * Settling must be legible from the shape alone: a short band on an unlit track
 * and no filled arc anywhere.
 */
import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { colors } from '../../../theme';
import {
  __resetReduceMotionForTest,
  __setReduceMotionForTest,
} from '../../../utils/reduceMotion';
import { ScoreGauge, type GaugeReading } from '../ScoreGauge';

type Tree = ReactTestRenderer.ReactTestRenderer;
type Props = Record<string, unknown> & { style?: unknown };

const RANGE = { low: 58, high: 75 };
const settled = (score: number): GaugeReading => ({ state: 'settled', score });
const settling: GaugeReading = {
  state: 'settling',
  score: 47,
  range: { low: 43, high: 57 },
};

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
const style = (testID: string): Record<string, unknown> =>
  Object.assign(
    {},
    ...[find(testID)?.style].flat(Infinity as 1).filter(Boolean),
  );
const text = (testID: string) => String(find(testID)?.children ?? '');

afterEach(() => {
  act(() => tree.unmount());
  __resetReduceMotionForTest();
  jest.useRealTimers();
});

describe('settled', () => {
  it('is one filled arc, one number and HOLDING in the colour of the arc', () => {
    render(<ScoreGauge reading={settled(72)} />);
    expect(find('gauge-arc')?.stroke).toBe(colors.scoreArc);
    expect(find('gauge-band')).toBeNull();
    expect(text('hero-numeral')).toBe('72');
    expect(find('hero-range')).toBeNull();
    expect(text('gauge-word')).toBe('HOLDING');
    expect(style('gauge-word').color).toBe(colors.scoreArc);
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
      expect(find('gauge-arc')?.strokeOpacity).toBe(1);
    }
  });
});

describe('settling', () => {
  it('is a steel band and a range, with no filled arc and no glow', () => {
    render(<ScoreGauge reading={settling} />);
    expect(find('gauge-band')?.stroke).toBe(colors.settlingText);
    expect(find('gauge-arc')).toBeNull();
    expect(find('gauge-glow')).toBeNull();
    expect(text('hero-range')).toBe('43–57');
    expect(find('hero-numeral')).toBeNull();
    expect(text('gauge-word')).toBe('SETTLING');
    expect(style('gauge-word').color).toBe(colors.settlingText);
  });

  it('shows one number, not a range, when both ends are the same', () => {
    render(
      <ScoreGauge reading={{ state: 'settling', score: 50, range: null }} />,
    );
    expect(text('hero-numeral')).toBe('50');
    expect(find('gauge-band')).not.toBeNull();
    expect(text('gauge-word')).toBe('SETTLING');
  });
});

describe('with nothing scored', () => {
  it('is an unlit track that says so', () => {
    render(<ScoreGauge reading={{ state: 'none' }} />);
    expect(find('gauge-arc')).toBeNull();
    expect(find('gauge-band')).toBeNull();
    expect(text('gauge-word')).toBe('NO READING');
  });
});

describe('the day the range closes', () => {
  it('starts from the last range and ends on the score', () => {
    jest.useFakeTimers();
    __setReduceMotionForTest(false);
    render(<ScoreGauge reading={settled(72)} settlingFrom={RANGE} />);

    // The first frame is still yesterday's state, in shape, number and word.
    expect(text('hero-range')).toBe('58–75');
    expect(find('gauge-band')?.strokeOpacity).toBe(1);
    expect(find('gauge-arc')?.strokeOpacity).toBe(0);
    expect(text('gauge-word')).toBe('SETTLING');
    expect(style('gauge-word').color).toBe(colors.settlingText);
    const start = find('gauge-arc')?.d;

    act(() => {
      jest.advanceTimersByTime(5000);
    });
    expect(find('gauge-band')).toBeNull();
    expect(find('hero-range')).toBeNull();
    expect(find('gauge-arc')?.d).not.toBe(start);
    expect(find('gauge-arc')?.strokeOpacity).toBe(1);
    expect(text('hero-numeral')).toBe('72');
    expect(text('gauge-word')).toBe('HOLDING');
  });

  it('goes straight to the answer under Reduce Motion', () => {
    __setReduceMotionForTest(true);
    render(<ScoreGauge reading={settled(72)} settlingFrom={RANGE} />);
    expect(find('gauge-band')).toBeNull();
    expect(text('hero-numeral')).toBe('72');
    expect(text('gauge-word')).toBe('HOLDING');
  });
});
