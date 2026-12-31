/**
 * DOPE — Theme entry point.
 *
 * Single source of truth for design tokens. Import from this module everywhere
 * and never hardcode a colour, a size or a radius in a component; the guard is
 * in __tests__/noHardcodedValues.test.ts.
 */
import { colors, palette } from './colors';
import { sections } from './sections';
import { spacing } from './spacing';
import { radius } from './radius';
import { typography } from './typography';

export const theme = {
  colors,
  sections,
  spacing,
  radius,
  typography,
} as const;

export type Theme = typeof theme;

export { colors, palette, sections, spacing, radius, typography };
export * from './colors';
export * from './sections';
export * from './SectionContext';
export * from './motion';
export * from './spacing';
export * from './radius';
export * from './typography';
