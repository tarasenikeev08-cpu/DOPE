/**
 * DOPE — Typography tokens
 *
 * NEUTRAL PLACEHOLDER — tone undecided. Uses the iOS system face (San
 * Francisco) as a safe default; no custom font bundled yet. Swap `fontFamily`
 * here when a brand face is chosen. Sizes are a plain modular scale — not tuned
 * to any particular tone.
 */
import { Platform } from 'react-native';

export const fontFamily = {
  // `undefined` → platform system font (SF on iOS, Roboto on Android).
  // Replace with a bundled face later, e.g. 'DOPE-Regular'.
  system: Platform.select({ ios: undefined, android: undefined }),
} as const;

export const fontSize = {
  display: 44, // Focus Score hero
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
  tight: -0.5,
  normal: 0,
  wide: 1.2, // eyebrows / overlines
} as const;

export const typography = {
  fontFamily,
  fontSize,
  fontWeight,
  lineHeight,
  letterSpacing,
} as const;
