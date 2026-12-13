/**
 * DOPE colour tokens — the revised direction.
 *
 * Warm charcoal, not pure black. Two state hues instead of one accent: ochre
 * for the good state, terracotta for attention, from separate hue families so
 * they cannot be mistaken for each other.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * THE -text SUFFIX
 * ══════════════════════════════════════════════════════════════════════════
 * Every state hue is named `…Text`. The app uses these as INK and nothing
 * else today. The suffix is load-bearing: it stops someone reaching for a
 * text value as a background, which is the exact bug the accent/accentFill
 * split had to fix once already. When a filled control eventually appears it
 * gets its own `…Fill` token, with the label colour stated beside it.
 *
 * (The spec writes these hyphenated — `accent-text`. Camel-cased here because
 * a hyphenated key would need quoting at every call site in StyleSheet.)
 *
 * ══════════════════════════════════════════════════════════════════════════
 * MEASURED, AND FOUR VALUES LIFTED
 * ══════════════════════════════════════════════════════════════════════════
 * Every pair was measured against base #141211 before being written down.
 * Four failed and were lifted by the minimum needed, keeping the hue:
 *
 *   text muted    #6F6862 -> #847B74   3.41 -> 4.51   body text, 1.4.3
 *   tab inactive  #5F5952 -> #847C72   2.70 -> 4.54   9px label, 1.4.3
 *   inactive mark #3A3632 -> #676058   1.56 -> 3.02   routine slot, 1.4.11
 *   range dash    #565E62 -> #5A6266   2.82 -> 3.00   glyph, 1.4.11
 *
 * The dividers are deliberately NOT lifted: at 1.26 they are decorative
 * separation, not component boundaries, and raising them would turn
 * hairlines into outlines.
 */
const palette = {
  /** App background — warm charcoal, not pure black. */
  base: '#141211',
  /** 0.5px hairlines between rows. Decorative; exempt from 1.4.11. */
  divider: '#2A2724',
  /**
   * Unfilled routine silhouettes. Lifted from the spec's #3A3632, which
   * measured 1.56:1 — the user could not see how many slots remained.
   */
  inactiveMark: '#676058',

  // ── State hues: two families, never confusable ──────────────────────────
  /** Settled score, HOLDING, filled routine marks. 8.12:1 as ink. */
  ochre: '#D9A05B',
  /** Settling score, SETTLING. 7.33:1. */
  slate: '#94A5AC',
  /** The range dash. Lifted from #565E62 (2.82) to clear the glyph floor. */
  slateDim: '#5A6266',
  /** Blocking status and attention states. A separate hue family from ochre. */
  terracotta: '#C47A5C',

  // ── Ink ramp ────────────────────────────────────────────────────────────
  textPrimary: '#E6DED6', // 14.04
  textValue: '#DDD6CE', // 12.97 — row values
  textBody: '#C4BCB4', // 9.96 — nudge line, first clause
  textLabel: '#8B837B', // 5.01 — row labels
  /** Secondary clause, empty values, meta. Lifted from #6F6862 (3.41). */
  textMuted: '#847B74', // 4.51
  /** Inactive tab at 9px. Lifted from #5F5952 (2.70). */
  tabInactive: '#847C72', // 4.54
} as const;

export const colors = {
  // ── Surfaces ────────────────────────────────────────────────────────────
  // The spec declares no surface token: the direction is flat base with
  // hairline separation, so every surface IS the base. Pressed and selected
  // states use opacity and ink, never a lifted panel — a lifted panel also
  // measured worse for muted text (4.51 -> 4.23 at one step up).
  background: palette.base,
  surface: palette.base,
  surfaceSunken: palette.base,
  surfaceElevated: palette.base,

  border: palette.divider,
  borderStrong: palette.inactiveMark,
  divider: palette.divider,

  // ── Ink ─────────────────────────────────────────────────────────────────
  textPrimary: palette.textPrimary,
  textValue: palette.textValue,
  /** Body copy. The old `textSecondary`, renamed to the spec's word. */
  textSecondary: palette.textBody,
  textBody: palette.textBody,
  textLabel: palette.textLabel,
  textMuted: palette.textMuted,

  // ── State inks ──────────────────────────────────────────────────────────
  /** Ochre as INK: the settled score, HOLDING, filled marks. */
  accentText: palette.ochre,
  /** Slate as INK: the settling range and the SETTLING word. */
  settlingText: palette.slate,
  /** The dash between the two range numbers. Dimmer than the numerals. */
  settlingDashText: palette.slateDim,
  /** Terracotta as INK: blocking status and attention. */
  blockingText: palette.terracotta,

  // ── Fills, with their mandatory label colour ────────────────────────────
  // White on ochre measures 2.30:1 and must never appear. Dark on ochre is
  // 8.12:1. Any future ochre fill uses `onAccentFill` for its label.
  accentFill: palette.ochre,
  onAccentFill: palette.base,
  blockingFill: palette.terracotta,
  onBlockingFill: palette.base,

  // ── Component aliases ───────────────────────────────────────────────────
  accent: palette.ochre,
  statusActive: palette.ochre,
  statusIdle: palette.textLabel,
  warning: palette.terracotta,
  danger: palette.terracotta,
  success: palette.ochre,
  info: palette.slate,

  tabActive: palette.textPrimary,
  tabInactive: palette.tabInactive,

  trendBar: palette.inactiveMark,
  trendBarCurrent: palette.ochre,
  trendUp: palette.ochre,
  trendDown: palette.terracotta,
  trendFlat: palette.textLabel,

  progressTrack: palette.inactiveMark,
  progressTrackRecorded: palette.textLabel,
  progressFill: palette.ochre,

  textOnAccent: palette.base,
  transparent: 'transparent',
} as const;

export type ColorToken = keyof typeof colors;
export { palette };
