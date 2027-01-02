/**
 * DOPE — Spacing scale, on an 8-point grid.
 *
 * `xs` is the one half step, for two lines of text that belong together.
 * `tile` and `card` are the two deliberate exceptions, 12 and 20.
 *
 * For layout that should track the screen, pass a token through `wp()`/`hp()`
 * from `src/utils/proportions.ts` rather than writing a number.
 */
export const spacing = {
  none: 0,
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
  /** Between tiles in a grid. */
  tile: 12,
  /** Card padding. */
  card: 20,
  /** Each side of the Routine screen: a tenth of the width. */
  margin: 40,
} as const;

export type SpacingToken = keyof typeof spacing;
