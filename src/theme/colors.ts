/**
 * DOPE — Color tokens
 *
 * TONE: SETTLED — grounded, calm, serious, premium. Focused, not playful; the
 * brand name carries the personality, the interface does not wink. Depth comes
 * from stepped surfaces and hairlines, never from shadows or gloss.
 *
 * Tier 1 — palette:  raw values, the ONLY place hex lives.
 * Tier 2 — colors:   semantic aliases named by purpose (background, textPrimary…).
 *
 * Screens never touch `palette` or hex directly, so the whole app retones from
 * here. ONE accent only: restraint is what reads as premium.
 */

// ── Tier 1: palette (raw values) ─────────────────────────────────────────────
const palette = {
  black: '#000000',
  white: '#FFFFFF',

  // Neutral ramp, very slightly cool — reads as graphite rather than plastic.
  neutral950: '#0B0C0E', // app background
  neutral900: '#131519', // surface
  neutral850: '#181B20', // sunken fill (tracks, wells)
  neutral800: '#1D2126', // elevated surface
  neutral700: '#272C33', // hairline
  neutral600: '#39404A', // strong border
  // Meaningful inert marks (unfilled progress, past trend bars). Light enough
  // to clear the 3:1 non-text contrast floor on both surface and background.
  neutral500: '#616670',
  // Muted text. Lightened from #6B7380, which failed 4.5:1 on every surface it
  // was used on (4.09:1 on background, 3.82:1 on cards).
  neutral400: '#868D99',
  neutral300: '#98A1AE', // secondary text
  neutral200: '#C3CAD4',
  neutral100: '#E8EBEF', // primary text

  // The single accent: a measured steel blue. Signals focus, not excitement.
  accent600: '#2F55AC',
  // Accent SURFACES that carry white text. One step deeper than accent500,
  // because white on accent500 measures 3.96:1 and fails 1.4.3 — which is
  // every primary button in the app. White on this is 4.92:1. The visible
  // brand blue is unchanged: accent500 still draws every mark and every
  // accent-coloured word; only filled controls sit on this.
  accent550: '#3F6BD4',
  accent500: '#4C7BE8',
  accent400: '#7CA0F2',

  // Functional feedback — used for data meaning, never decoration.
  warning500: '#D99A2B',
  danger500: '#DC4C4F',
  success500: '#2E9E6B',
} as const;

// ── Tier 2: semantic colors (name by purpose, not appearance) ────────────────
export const colors = {
  background: palette.neutral950,
  surface: palette.neutral900,
  surfaceElevated: palette.neutral800,
  surfaceSunken: palette.neutral850,
  border: palette.neutral700,
  borderStrong: palette.neutral600,

  textPrimary: palette.neutral100,
  textSecondary: palette.neutral300,
  textMuted: palette.neutral400,
  textOnAccent: palette.white,

  /** Marks, graphics and accent-coloured TEXT. 4.62:1 on a card. */
  accent: palette.accent500,
  /**
   * Accent used as a FILLED SURFACE behind white text — buttons, selected
   * segments, checked boxes. A separate token because a fill and a label
   * have opposite contrast requirements and one value cannot satisfy both:
   * light enough to read as text ON the dark UI, dark enough for white text
   * to read on IT. See the measured numbers in contrast.test.ts.
   */
  accentFill: palette.accent550,
  accentPressed: palette.accent600,
  accentBright: palette.accent400,
  info: palette.accent500,

  warning: palette.warning500,
  danger: palette.danger500,
  success: palette.success500,

  tabActive: palette.accent500,
  tabInactive: palette.neutral400,

  // ── Component-level aliases (tier 3) ──────────────────────────────────────
  // Status indicators
  statusActive: palette.success500,
  statusIdle: palette.neutral400,
  // Trend / sparkline marks
  trendBar: palette.neutral500,
  trendBarCurrent: palette.accent500,
  trendUp: palette.success500,
  trendDown: palette.danger500,
  trendFlat: palette.neutral400,
  // Progress. Three distinguishable non-text states, each >= 3:1 on surface:
  // filled (accent), recorded-but-not-done (neutral400), not yet (neutral500).
  progressTrack: palette.neutral500,
  progressTrackRecorded: palette.neutral400,
  progressFill: palette.accent500,

  transparent: 'transparent',
} as const;

export type ColorToken = keyof typeof colors;
export { palette };
