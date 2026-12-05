/**
 * DOPE — Border radius tokens
 * NEUTRAL PLACEHOLDER — tone undecided. Moderate rounding as a safe default;
 * dial up for a more playful feel or down for a sharper one.
 */
export const radius = {
  none: 0,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  pill: 999,
} as const;

export type RadiusToken = keyof typeof radius;
