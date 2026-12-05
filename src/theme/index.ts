/**
 * DOPE — Theme entry point.
 *
 * Single source of truth for design tokens. One neutral placeholder theme
 * ships now (tone undecided); the shape is structured so a re-skin or a light
 * theme later means editing tokens, not screens. Import tokens from this module
 * everywhere and never hardcode colors, sizes, or radii in components.
 */
import { colors, palette } from './colors';
import { spacing } from './spacing';
import { radius } from './radius';
import { typography } from './typography';

export const theme = {
  colors,
  spacing,
  radius,
  typography,
} as const;

export type Theme = typeof theme;

export { colors, palette, spacing, radius, typography };
export * from './colors';
export * from './spacing';
export * from './radius';
export * from './typography';
