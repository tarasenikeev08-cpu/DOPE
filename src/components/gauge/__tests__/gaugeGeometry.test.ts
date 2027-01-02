/**
 * The arc, as arithmetic: that it shows the range it was given and nothing
 * more, and that no text reaches the stroke at any type size.
 */
import {
  GAUGE_START,
  GAUGE_SWEEP,
  TEXT_CLEARANCE,
  angleForScore,
  boxClearance,
  capDegrees,
  capLine,
  distanceToStroke,
  gaugeBox,
  layoutGaugeText,
  lightForScore,
  scoreSpan,
  trackSpan,
} from '../gaugeGeometry';
import { typography } from '../../../theme';

/** Home's arc on the 390pt reference phone. */
const RADIUS = 112;
const STROKE = 14;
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

  it('draws any range and nothing outside it', () => {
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

  it('is drawn symmetrically about its own centre line', () => {
    const track = trackSpan(RADIUS, STROKE);
    // Equal angles either side of straight up, so the two ends are level.
    expect(270 - track.from).toBeCloseTo(track.to - 270, 6);
    const box = gaugeBox(RADIUS, STROKE, 11);
    expect(box.centreX).toBeCloseTo(box.width / 2, 6);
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

describe('distance to the stroke', () => {
  it('is measured to the ink, beside the arc and below its ends', () => {
    const inner = RADIUS - STROKE / 2;
    expect(distanceToStroke(0, 0, RADIUS, STROKE)).toBeCloseTo(inner, 6);
    expect(distanceToStroke(inner, 0, RADIUS, STROKE)).toBeCloseTo(0, 6);
    expect(distanceToStroke(0, -inner, RADIUS, STROKE)).toBeCloseTo(0, 6);
    // Straight down there is no arc, only the opening between its two ends.
    expect(distanceToStroke(0, inner, RADIUS, STROKE)).toBeGreaterThan(40);
    // The same on either side.
    expect(distanceToStroke(-60, 30, RADIUS, STROKE)).toBe(
      distanceToStroke(60, 30, RADIUS, STROKE),
    );
  });
});

describe('text inside the arc', () => {
  /** Every iOS text size, from the default to the largest accessibility one. */
  const SCALES = [1, 1.12, 1.35, 1.64, 1.94, 2.35, 2.76, 3.12];
  /** Advance per character in em, measured wide in SF. */
  const DIGIT = 0.65;
  const LETTER = 0.55;
  const PILL = {
    size: typography.fontSize.caption,
    ems: 10,
    padX: 12,
    padY: 4,
  };
  const WORD = { size: typography.fontSize.state, ems: 6.3, padX: 0, padY: 0 };
  /** The same choice useGaugeLayout makes. */
  const slotAt = (scale: number) => (scale <= 1.15 ? PILL : WORD);

  const layout = (scale: number, noteChars = 0) =>
    layoutGaugeText({
      radius: RADIUS,
      stroke: STROKE,
      numeralScale: Math.min(scale, 1.3),
      textScale: Math.min(scale, 1.6),
      numeral: typography.fontSize.hero,
      note: typography.fontSize.caption,
      slot: slotAt(scale),
      noteChars,
    });
  const clearance = (width: number, top: number, height: number) =>
    boxClearance(width, top, height, RADIUS, STROKE);

  it.each(SCALES)('clears the stroke at %sx', scale => {
    for (const note of ['From yesterday', 'From 28 Sep', '']) {
      const at = layout(scale, note.length);
      const slot = slotAt(scale);
      for (const [width, top, height] of [
        [3 * DIGIT * at.numeralSize, at.numeralTop, at.numeralHeight],
        [slot.ems * at.slotSize + 2 * slot.padX, at.slotTop, at.slotHeight],
        [note.length * LETTER * at.noteSize, at.noteTop, at.noteHeight],
      ]) {
        expect(clearance(width, top, height)).toBeGreaterThanOrEqual(
          TEXT_CLEARANCE,
        );
      }
      // Nor do the lines touch each other.
      expect(at.slotTop).toBeGreaterThan(at.numeralTop + at.numeralHeight);
      expect(at.noteTop).toBeGreaterThanOrEqual(at.slotTop + at.slotHeight);
    }
  });

  it('gives the number its full 72 at the ordinary size, pill and all', () => {
    expect(layout(1, 14).numeralSize).toBe(typography.fontSize.hero);
    // And never less, until type is large enough that the pill moves out.
    expect(layout(1.12).numeralSize).toBeGreaterThanOrEqual(72);
  });

  it('centres the number and what is under it on the arc, as one group', () => {
    for (const scale of SCALES) {
      const at = layout(scale, 13);
      expect(at.numeralTop).toBeCloseTo(-(at.slotTop + at.slotHeight), 6);
    }
  });

  it('centres the note between the two ends of the arc', () => {
    const at = layout(1, 13);
    expect(at.noteTop + at.noteHeight / 2).toBeCloseTo(
      capLine(RADIUS, STROKE),
      6,
    );
  });

  it('moves nothing when the note comes or goes', () => {
    const { numeralTop, slotTop } = layout(1);
    expect(layout(1, 14)).toMatchObject({ numeralTop, slotTop });
  });

  it('lets the word grow with the type size', () => {
    expect(layout(3.12).slotSize).toBeGreaterThan(layout(1.35).slotSize);
  });
});

describe('the ring on Home', () => {
  it('is about 60% of the width of the screen', () => {
    const diameter = gaugeBox(RADIUS, STROKE, 0).width;
    expect(diameter / 390).toBeGreaterThan(0.58);
    expect(diameter / 390).toBeLessThan(0.62);
  });
});
