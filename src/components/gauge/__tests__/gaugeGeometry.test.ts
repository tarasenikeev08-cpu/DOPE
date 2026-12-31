/**
 * The arc, as arithmetic: that it shows the range it was given and nothing
 * more, and that no text reaches the stroke at any type size.
 */
import {
  GAUGE_START,
  GAUGE_SWEEP,
  TEXT_CLEARANCE,
  angleForScore,
  capDegrees,
  layoutGaugeText,
  lightForScore,
  scoreSpan,
  trackSpan,
} from '../gaugeGeometry';

const RADIUS = 104;
const STROKE = 16;
const cap = capDegrees(RADIUS, STROKE);
/** The scores a drawn stroke reaches, round caps included. */
const reach = (low: number, high: number) => {
  const span = scoreSpan(low, high, RADIUS, STROKE);
  const score = (angle: number) => ((angle - GAUGE_START) / GAUGE_SWEEP) * 100;
  return { low: score(span.from - cap), high: score(span.to + cap) };
};

describe('the arc', () => {
  it('sweeps 270 degrees with the opening at the bottom', () => {
    expect(angleForScore(0)).toBe(135);
    expect(angleForScore(50)).toBe(270); // straight up
    expect(angleForScore(100)).toBe(405);
  });

  it('fills to the score exactly, caps included', () => {
    for (const score of [10, 43, 72, 100]) {
      expect(reach(0, score).low).toBeCloseTo(0, 6);
      expect(reach(0, score).high).toBeCloseTo(score, 6);
    }
  });

  it('draws a settling band over its range and nothing outside it', () => {
    for (const [low, high] of [
      [43, 57],
      [58, 75],
      [88, 100],
    ]) {
      expect(reach(low, high).low).toBeCloseTo(low, 6);
      expect(reach(low, high).high).toBeCloseTo(high, 6);
    }
  });

  it('draws a range narrower than the stroke as one dot in its middle', () => {
    const span = scoreSpan(50, 51, RADIUS, STROKE);
    expect(span.from).toBe(span.to);
    expect(span.from).toBeCloseTo(angleForScore(50.5), 6);
  });

  it('keeps even a dot at either end on the track', () => {
    const track = trackSpan(RADIUS, STROKE);
    expect(scoreSpan(0, 0, RADIUS, STROKE).from).toBeCloseTo(track.from, 6);
    expect(scoreSpan(100, 100, RADIUS, STROKE).to).toBeCloseTo(track.to, 6);
  });

  it('is visibly brighter on a better day, at every step', () => {
    const light = [0, 20, 40, 60, 80, 100].map(lightForScore);
    expect(light[0]).toBe(0);
    expect(light[5]).toBe(1);
    for (let i = 1; i < light.length; i += 1) {
      expect(light[i]).toBeGreaterThan(light[i - 1]);
    }
    // 60 and 80 are ordinary days, and still have to look different.
    expect(light[4] - light[3]).toBeGreaterThan(0.2);
  });
});

describe('text inside the arc', () => {
  const inner = RADIUS - STROKE / 2;
  /** Every iOS text size, from the default to the largest accessibility one. */
  const SCALES = [1, 1.12, 1.35, 1.64, 1.94, 2.35, 2.76, 3.12];
  /** Advance per character in em, measured wide: SF digits and tracked caps. */
  const DIGIT = 0.65;
  const CAPITAL = 0.84;

  const layout = (scale: number, rangeChars: number, wordChars: number) =>
    layoutGaugeText({
      radius: RADIUS,
      stroke: STROKE,
      numeralScale: Math.min(scale, 1.3),
      wordScale: Math.min(scale, 1.6),
      numeral: 72,
      range: 48,
      word: 12,
      wordChars,
      rangeChars,
    });
  const corner = (width: number, top: number, bottom: number) =>
    Math.hypot(width / 2, Math.max(Math.abs(top), Math.abs(bottom)));

  it.each(SCALES)('clears the stroke at %sx', scale => {
    for (const [word, range] of [
      ['HOLDING', '43–57'],
      ['SETTLING', '88–100'],
      ['NO READING', '43–57'],
    ]) {
      const at = layout(scale, range.length, word.length);
      const limit = inner - TEXT_CLEARANCE;
      const bottom = at.numeralTop + at.numeralHeight;
      const middle = (at.numeralTop + bottom) / 2;
      const half = at.rangeSize * 0.52;
      expect(
        corner(3 * DIGIT * at.numeralSize, at.numeralTop, bottom),
      ).toBeLessThanOrEqual(limit);
      expect(
        corner(
          range.length * DIGIT * at.rangeSize,
          middle - half,
          middle + half,
        ),
      ).toBeLessThanOrEqual(limit);
      expect(
        corner(
          word.length * CAPITAL * at.wordSize,
          at.wordTop,
          at.wordTop + at.wordHeight,
        ),
      ).toBeLessThanOrEqual(limit);
      // Nor do the number and the word touch each other.
      expect(at.wordTop).toBeGreaterThan(bottom);
    }
  });

  it('lets the word grow with the type size', () => {
    expect(layout(3.12, 5, 8).wordSize).toBeGreaterThan(
      layout(1, 5, 8).wordSize,
    );
  });

  it('keeps the word still when the range closes into a number', () => {
    // Same word slot for a range and for a score.
    expect(layout(1, 5, 8).wordTop).toBe(layout(1, 6, 8).wordTop);
  });
});
