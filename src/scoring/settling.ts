/**
 * Whether a stored score is still settling, and the band it could settle in.
 *
 * One definition, because three surfaces state it: the Home hero, the Trends
 * card and the home-screen widget. The widget used to work it out from
 * `confidence`, which also falls when few signals are present, so for anyone
 * with one kind of input it said "Settling" forever while the app said HOLDING.
 */
import type { FocusScoreRecord } from '../data/models';
import { BASELINE_SCORE } from './focusScore';

export type SettlingRange = { low: number; high: number };

type Scored = Pick<FocusScoreRecord, 'score' | 'breakdown'>;

/**
 * True while the warm-up hedge is still pulling the score toward 50. A score
 * stored before the factor was recorded counts as settled.
 */
export function isSettling(record: Scored): boolean {
  return (record.breakdown.warmUpFactor ?? 1) < 1;
}

/**
 * The band the settled score could land in, given today's data. Not a fixed
 * spread: one end is what the engine reports now, the other is what the same
 * inputs would report with the warm-up hedge gone. Breadth is held fixed, since
 * it depends on the inputs and not on time. The ends meet on day seven.
 *
 * null once settled, or when no raw value was stored.
 */
export function settlingRange(record: Scored): SettlingRange | null {
  const { rawValue, breadthFactor } = record.breakdown;
  if (!isSettling(record) || rawValue === undefined) {
    return null;
  }
  const settled = Math.round(
    BASELINE_SCORE + (rawValue - BASELINE_SCORE) * (breadthFactor ?? 1),
  );
  return {
    low: Math.min(record.score, settled),
    high: Math.max(record.score, settled),
  };
}
