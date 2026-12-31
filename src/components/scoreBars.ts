/**
 * How bright a bar is.
 *
 * Height carries the value and brightness repeats it, so the best day is the
 * one that stands out before anything is read. The dimmest bar stops at 66%
 * because fuchsia at 65% drops under 3:1 on Home's card, and a bar nobody can
 * see is not a low score, it is a missing one.
 */
export const DIMMEST_BAR = 0.66;

/** `ratio` is the bar's value against the brightest one shown, 0 to 1. */
export function barOpacity(ratio: number): number {
  const clamped = Math.min(1, Math.max(0, ratio));
  return DIMMEST_BAR + (1 - DIMMEST_BAR) * clamped;
}

/** Below this spread, days are too alike for brightness to separate them. */
const FULL_SPREAD = 20;

/**
 * The same, for scores: the best day shown is always at full brightness and the
 * rest fall away from it. Two days a point apart look a point apart, because the
 * fall-off is never stretched over less than FULL_SPREAD points.
 */
export function scoreOpacity(
  score: number,
  shown: readonly (number | null)[],
): number {
  const scores = shown.filter((value): value is number => value !== null);
  const best = Math.max(...scores, score);
  const lowest = Math.min(...scores, score);
  const spread = Math.max(FULL_SPREAD, best - lowest);
  return barOpacity(1 - (best - score) / spread);
}
