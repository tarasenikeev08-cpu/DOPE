/**
 * DOPE — Typography tokens.
 *
 * ONE PAIRING, USED EVERYWHERE: a large numeral (24 to 44) with a 10px
 * tracked-out uppercase label above it. See `Stat`. Everything else on a card
 * is body or caption, and there is nothing in between competing with the
 * number.
 *
 * Sizes are at the 390x844 reference and scaled at the use site with `wp()`,
 * so type grows with the device. Dynamic Type then multiplies on top.
 *
 * Tracking is written in points, converted from em at the size each token is
 * used at: 0.14em at 10px is 1.4pt, 0.16em at 12px is 1.92pt, 0.08em at 9px is
 * 0.72pt.
 */
import { Platform } from 'react-native';

export const fontFamily = {
  // `undefined` → platform system font (SF on iOS). Replace with a bundled
  // face later, e.g. 'DOPE-Regular'.
  system: Platform.select({ ios: undefined, android: undefined }),
} as const;

export const fontSize = {
  /** The number inside the score arc. One number, so it can be this large. */
  hero: 72,
  /** Two numbers and a dash, in the same space. */
  heroRange: 48,
  /** HOLDING / SETTLING. */
  state: 12,

  // ── Numerals: the large half of the pairing ─────────────────────────────
  numeralLg: 44,
  numeralMd: 32,
  numeralSm: 24,
  /** The unit or "of 4" beside a numeral. */
  unit: 14,

  h1: 30,
  h2: 24,
  h3: 20,
  body: 16,
  label: 14,
  caption: 12,
  micro: 11,
  /** The small half of the pairing: tracked out, uppercase. */
  eyebrow: 10,
  /** Tab labels only. Capped at 1.6x; see FloatingTabBar. */
  tab: 9,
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
  /** 0.16em at 12px — the state word. */
  state: 1.92,
  /** 0.14em at 10px — every eyebrow. */
  eyebrow: 1.4,
  /** 0.08em at 9px — tab labels. */
  tab: 0.72,
  /** Headings and body labels. */
  tight: -0.4,
  /** Large numerals close up a little more. */
  numeral: -0.8,
  normal: 0,
} as const;

/**
 * Monospaced digits. Applied to every number that can change (score, counts,
 * times) so the layout does not twitch as values update — and so the two
 * numbers of a settling range stay the same width as it narrows.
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
