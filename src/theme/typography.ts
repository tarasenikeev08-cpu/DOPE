/**
 * DOPE — Typography tokens
 *
 * TONE: SETTLED. The type does the work — one very large numeral, small
 * wide-tracked uppercase for state and labels, and almost nothing in between.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * THIN IS FOR THE HERO AND NOTHING ELSE
 * ══════════════════════════════════════════════════════════════════════════
 * `fontWeight.thin` ('100') exists for the score numeral alone, where it is
 * 98px tall. At any smaller size a hairline stroke stops being refined and
 * starts being hard to read, and iOS renders it thinner still on a dark
 * background. Nothing below the hero uses it.
 *
 * Sizes are at the 390x844 reference and scaled at the use site with `wp()`,
 * so type grows with the device.
 *
 * Tracking is written in points, converted from the spec's em values at the
 * size each token is used at: 0.16em at 11px is 1.76pt, 0.14em at 11px is
 * 1.54pt, 0.08em at 9px is 0.72pt.
 */
import { Platform } from 'react-native';

export const fontFamily = {
  // `undefined` → platform system font (SF on iOS). Replace with a bundled
  // face later, e.g. 'DOPE-Regular'.
  system: Platform.select({ ios: undefined, android: undefined }),
} as const;

export const fontSize = {
  /** The Focus Score numeral. The spine of the app. */
  hero: 98,
  /** Each number of the settling range. Two must fit with a dash between. */
  heroRange: 56,
  /** HOLDING / SETTLING, beneath the numeral. */
  state: 11,
  h1: 30,
  h2: 24,
  h3: 20,
  body: 16,
  /** Row values — Routine, Focus time, Check-in, Blocking. */
  value: 13,
  label: 14,
  caption: 12,
  /** Row labels, eyebrows, meta. */
  micro: 11,
  /** Tab labels only. Capped at 1.6x; see MainTabs. */
  tab: 9,
} as const;

export const fontWeight = {
  /** HERO ONLY. See the note at the top of this file. */
  thin: '100',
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
  /**
   * +0.01em at 98px. Positive, not negative: at weight 100 the counters are
   * already fragile, and pulling the glyphs together closes them up. The old
   * -5 belonged to a bold numeral.
   */
  hero: 0.98,
  /** 0.16em at 11px — the state word. */
  state: 1.76,
  /** 0.14em at 11px — row labels and eyebrows. */
  label: 1.54,
  /** 0.08em at 9px — tab labels. */
  tab: 0.72,
  tight: -0.4,
  normal: 0,
  /** Retained alias for existing eyebrows. */
  wide: 1.54,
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
