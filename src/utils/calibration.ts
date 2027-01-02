/**
 * Calibration: how the first few days of the Focus Score are shown.
 *
 * Presentation only. The engine keeps its own seven-day warm-up and this changes
 * none of it; it decides whether a score is drawn in grey or in colour.
 *
 *   none         no day of data yet, even if the engine stored a number. That
 *                number would be its starting point of 50 and nothing else.
 *   calibrating  one to three days
 *   settled      four or more
 */
import type { FocusScoreRecord } from '../data/models';
import { WARM_UP_DAYS } from '../scoring/focusScore';

/** Days of data before the score is shown in colour. */
export const CALIBRATION_DAYS = 4;

export type CalibrationState = 'none' | 'calibrating' | 'settled';

type Scored = Pick<FocusScoreRecord, 'breakdown'>;

/**
 * Days of data behind a score. Records from before the engine stored the count
 * have a warm-up factor at most; with neither, they are old enough to be settled.
 */
export function daysBehind({ breakdown }: Scored): number {
  return (
    breakdown.daysOfData ??
    Math.round((breakdown.warmUpFactor ?? 1) * WARM_UP_DAYS)
  );
}

export function calibrationState(record: Scored | null): CalibrationState {
  const days = record === null ? 0 : daysBehind(record);
  return days === 0
    ? 'none'
    : days < CALIBRATION_DAYS
    ? 'calibrating'
    : 'settled';
}
