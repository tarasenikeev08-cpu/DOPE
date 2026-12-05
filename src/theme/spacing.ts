/**
 * DOPE — Spacing scale (4pt base)
 *
 * Fixed scale for small, consistent gaps (padding, stack gaps, hairlines).
 * For LAYOUT-level sizing (hero blocks, screen gutters, large gaps) use the
 * proportion helpers in `src/utils/proportions.ts` so sizes track the
 * 390×844 reference screen — the Ember proportions principle.
 */
export const spacing = {
  none: 0,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

export type SpacingToken = keyof typeof spacing;
