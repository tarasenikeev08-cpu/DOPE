/**
 * The score arc, as arithmetic.
 *
 * Pure, because three things have to agree on it: the drawing, the tests that
 * prove nothing touches the stroke, and ios/DOPEWidget/DopeWidgetViews.swift, which
 * is the same maths for the widget.
 *
 * Angles are in degrees, clockwise from three o'clock with y pointing down,
 * which is SVG's convention and SwiftUI's. The sweep starts at lower left (135)
 * and runs over the top to lower right (405), leaving the opening at the bottom.
 */
export const GAUGE_START = 135;
export const GAUGE_SWEEP = 270;

/** Between the text and the inner edge of the stroke, at every type size. */
export const TEXT_CLEARANCE = 8;

/** The centres of the two round caps of a stroke, in degrees. */
export type ArcSpan = { from: number; to: number };

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value));

/** Where a score sits along the sweep. */
export function angleForScore(score: number): number {
  return GAUGE_START + (clamp(score, 0, 100) / 100) * GAUGE_SWEEP;
}

/** How much of the sweep half a round cap covers. */
export function capDegrees(radius: number, stroke: number): number {
  return (stroke / 2 / radius) * (180 / Math.PI);
}

/** The whole track. Its caps reach 0 and 100 exactly, so nothing sits outside. */
export function trackSpan(radius: number, stroke: number): ArcSpan {
  const cap = capDegrees(radius, stroke);
  return { from: GAUGE_START + cap, to: GAUGE_START + GAUGE_SWEEP - cap };
}

/**
 * A stroke covering `low` to `high` and nothing beyond it.
 *
 * The round caps are INSIDE the range. Drawn the usual way they would hang over
 * each end by half the stroke, which on this arc is about a point and a half of
 * score: enough to turn 43 to 47 into something that looks like 41 to 49.
 *
 * A range narrower than the stroke is wide cannot be drawn as a band at all, so
 * it becomes a dot centred on the range. The number beside it is exact.
 */
export function scoreSpan(
  low: number,
  high: number,
  radius: number,
  stroke: number,
): ArcSpan {
  const cap = capDegrees(radius, stroke);
  const track = trackSpan(radius, stroke);
  const from = angleForScore(Math.min(low, high)) + cap;
  const to = angleForScore(Math.max(low, high)) - cap;
  if (from >= to) {
    const middle = clamp((from + to) / 2, track.from, track.to);
    return { from: middle, to: middle };
  }
  return { from, to };
}

/** An SVG path for a span. A zero-length span still draws its round cap. */
export function arcPath(
  centreX: number,
  centreY: number,
  radius: number,
  span: ArcSpan,
): string {
  // A true zero-length arc is dropped by some renderers.
  const to = Math.max(span.to, span.from + 0.05);
  const point = (degrees: number) =>
    `${(centreX + radius * Math.cos(toRadians(degrees))).toFixed(3)} ${(
      centreY +
      radius * Math.sin(toRadians(degrees))
    ).toFixed(3)}`;
  const largeArc = to - span.from > 180 ? 1 : 0;
  return `M ${point(span.from)} A ${radius} ${radius} 0 ${largeArc} 1 ${point(
    to,
  )}`;
}

/**
 * How brightly the arc is lit, 0 to 1.
 *
 * Only the light scales with the score: the glow around the arc and the hot
 * line inside it. The arc itself and the state word stay at full strength at
 * every score, because dimming those would drop them under the contrast floor on
 * exactly the days someone looks hardest.
 *
 * Raised to a power so that the ordinary range, 40 to 90, covers most of the
 * difference. Linear, 60 and 80 look the same.
 */
export function lightForScore(score: number): number {
  return Math.pow(clamp(score, 0, 100) / 100, 1.6);
}

/** Bounding box of the arc plus `bleed` on every side for the glow. */
export function gaugeBox(radius: number, stroke: number, bleed: number) {
  const outer = radius + stroke / 2;
  const drop = radius * Math.sin(toRadians(45)) + stroke / 2;
  return {
    width: 2 * (outer + bleed),
    height: outer + drop + 2 * bleed,
    centreX: outer + bleed,
    centreY: outer + bleed,
  };
}

// ── Text inside the arc ─────────────────────────────────────────────────────

/**
 * Widest advance per character, in em, rounded up. Tabular semibold digits in
 * SF run a little under this, and capitals are measured with their tracking.
 */
const DIGIT_EM = 0.66;
const CAPITAL_EM = 0.86;
/** Line boxes: digits have no descenders, so theirs is tight. */
const DIGIT_LINE = 1.05;
const CAPITAL_LINE = 1.3;
const STACK_GAP = 4;
/** Below this the numeral stops shrinking; the text is also read aloud. */
const MIN_NUMERAL = 16;

export type GaugeTextInput = {
  radius: number;
  stroke: number;
  /** Already capped by the caller. */
  numeralScale: number;
  wordScale: number;
  /** Sizes at 1x, in points. */
  numeral: number;
  range: number;
  word: number;
  /** Characters in the state word. */
  wordChars: number;
  /** Characters in the range, dash included. */
  rangeChars: number;
};

export type GaugeTextLayout = {
  numeralSize: number;
  rangeSize: number;
  wordSize: number;
  /** All measured down from the centre of the arc. */
  numeralTop: number;
  numeralHeight: number;
  wordTop: number;
  wordHeight: number;
  /** Widest a line of text may be, for the renderer's own shrink-to-fit. */
  maxWidth: number;
};

/** True when a box centred on the arc's axis stays inside the clear circle. */
function boxFits(
  width: number,
  top: number,
  bottom: number,
  limit: number,
): boolean {
  const reach = Math.max(Math.abs(top), Math.abs(bottom));
  return Math.hypot(width / 2, reach) <= limit;
}

/**
 * Sizes and places the number and the state word so that neither comes within
 * TEXT_CLEARANCE of the stroke, at any type size.
 *
 * The word holds its size and the numeral gives way: a word that shrinks at the
 * largest type settings is failing the person who chose them, and a slightly
 * smaller 72pt numeral is not. The word is placed under the full-size numeral
 * even while a smaller range is showing, so it holds still when the range closes.
 */
export function layoutGaugeText(input: GaugeTextInput): GaugeTextLayout {
  const limit = input.radius - input.stroke / 2 - TEXT_CLEARANCE;
  const place = (numeralSize: number, wordSize: number) => {
    const numeralHeight = numeralSize * DIGIT_LINE;
    const wordHeight = wordSize * CAPITAL_LINE;
    const total = numeralHeight + STACK_GAP + wordHeight;
    const numeralTop = -total / 2;
    const wordTop = numeralTop + numeralHeight + STACK_GAP;
    return { numeralHeight, wordHeight, numeralTop, wordTop };
  };

  let wordSize = input.word * input.wordScale;
  let numeralSize = input.numeral * input.numeralScale;
  const settles = () => {
    const at = place(numeralSize, wordSize);
    return (
      // "100", the widest single number, so 99 and 100 are set the same size.
      boxFits(
        3 * DIGIT_EM * numeralSize,
        at.numeralTop,
        at.numeralTop + at.numeralHeight,
        limit,
      ) &&
      boxFits(
        input.wordChars * CAPITAL_EM * wordSize,
        at.wordTop,
        at.wordTop + at.wordHeight,
        limit,
      )
    );
  };
  while (!settles() && numeralSize > MIN_NUMERAL) {
    numeralSize -= 0.5;
  }
  while (!settles() && wordSize > input.word) {
    wordSize -= 0.25;
  }

  const at = place(numeralSize, wordSize);
  const middle = at.numeralTop + at.numeralHeight / 2;
  let rangeSize = Math.min(input.range * input.numeralScale, numeralSize);
  const rangeFits = () => {
    const half = (rangeSize * DIGIT_LINE) / 2;
    return boxFits(
      input.rangeChars * DIGIT_EM * rangeSize,
      middle - half,
      middle + half,
      limit,
    );
  };
  while (!rangeFits() && rangeSize > MIN_NUMERAL) {
    rangeSize -= 0.5;
  }

  return {
    numeralSize,
    rangeSize,
    wordSize,
    maxWidth: 2 * limit,
    ...at,
  };
}
