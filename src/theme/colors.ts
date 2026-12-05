/**
 * DOPE — Color tokens
 *
 * NEUTRAL PLACEHOLDER — tone is undecided. DOPE may lean more playful, so
 * nothing here is a brand decision. This is a restrained, mode-agnostic
 * baseline chosen only so the shell renders cleanly; swap it freely once the
 * tone is set (bolder accent, warmer neutrals, light mode — all one-file edits).
 *
 * Tier 1 — palette:  raw values, the ONLY place hex lives.
 * Tier 2 — colors:   semantic aliases named by purpose (background, textPrimary…).
 *
 * To re-skin: edit `palette` values and/or remap `colors`. Screens never touch
 * palette or hex directly, so the whole app retones from here.
 */

// ── Tier 1: palette (raw values — neutral placeholders, edit to retone) ──────
const palette = {
  black: '#000000',
  white: '#FFFFFF',

  // Neutral gray ramp (no temperature bias — intentionally undecided)
  neutral950: '#0E0E10', // base background
  neutral900: '#17171A', // base surface
  neutral800: '#1F1F23', // elevated surface
  neutral700: '#2A2A2F', // hairline / border
  neutral600: '#3C3C43', // strong border
  neutral400: '#70707A', // muted text / inactive
  neutral300: '#9A9AA3', // secondary text
  neutral200: '#C2C2CA',
  neutral100: '#E9E9EE', // primary text on dark

  // Single placeholder accent — a plain, unopinionated blue.
  // Replace with the brand color once tone is decided.
  accent600: '#3A62C4',
  accent500: '#4C7DF0',
  accent400: '#6E97F4',

  // Functional feedback (not brand — safe to keep)
  warning500: '#E0A82E',
  danger500: '#E5484D',
  success500: '#30A46C',
} as const;

// ── Tier 2: semantic colors (name by purpose, not appearance) ────────────────
export const colors = {
  background: palette.neutral950,
  surface: palette.neutral900,
  surfaceElevated: palette.neutral800,
  border: palette.neutral700,
  borderStrong: palette.neutral600,

  textPrimary: palette.neutral100,
  textSecondary: palette.neutral300,
  textMuted: palette.neutral400,
  textOnAccent: palette.white,

  accent: palette.accent500, // placeholder — the one "brand" hook
  accentPressed: palette.accent600,
  accentBright: palette.accent400,
  info: palette.accent500,

  warning: palette.warning500,
  danger: palette.danger500,
  success: palette.success500,

  tabActive: palette.accent500,
  tabInactive: palette.neutral400,

  transparent: 'transparent',
} as const;

export type ColorToken = keyof typeof colors;
export { palette };
