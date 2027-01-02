/**
 * DOPE — Motion tokens.
 *
 * Nothing you press waits on any of these: they only ever describe something
 * that has already happened. All of them are skipped under Reduce Motion.
 */
export const motion = {
  /** The arc going from grey to its accent on the day calibration ends. */
  calibratedMs: 600,
  /** A sheet rising into place. */
  sheetMs: 240,
} as const;
