/**
 * DOPE — Typography tokens
 *
 * TONE: SETTLED — grounded, calm, serious, premium. The type does the work:
 * a very large, tightly-tracked numeral for the Focus Score, small wide-tracked
 * uppercase eyebrows for labels, and nothing in between competing with them.
 * Two or three sizes per view, never more.
 *
 * Sizes are expressed at the 390×844 reference and scaled at use site with
 * `wp()` from utils/proportions, so type grows with the device.
 */
import { Platform } from 'react-native';

export const fontFamily = {
  // `undefined` → platform system font (SF on iOS). Replace with a bundled
  // face later, e.g. 'DOPE-Regular'.
  system: Platform.select({ ios: undefined, android: undefined }),
} as const;

export const fontSize = {
  hero: 104, // the Focus Score numeral — the spine of the app
  heroUnit: 20, // the "/100" beside it
  display: 44,
  h1: 30,
  h2: 24,
  h3: 20,
  body: 16,
  label: 14,
  caption: 12,
  micro: 11,
} as const;

export const fontWeight = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
} as const;

export const lineHeight = {
  tight: 1.15,
  snug: 1.3,
  normal: 1.5,
} as const;

export const letterSpacing = {
  hero: -5, // large numerals need real negative tracking to look set, not stretched
  display: -1.2,
  tight: -0.4,
  normal: 0,
  wide: 1.4, // eyebrows / overlines
} as const;

/**
 * Monospaced digits. Applied to every number that can change (score, counts,
 * times) so the layout does not twitch as values update.
 */
export const tabularNums = { fontVariant: ['tabular-nums' as const] } as const;

export const typography = {
  fontFamily,
  fontSize,
  fontWeight,
  lineHeight,
  letterSpacing,
  tabularNums,
} as const;
