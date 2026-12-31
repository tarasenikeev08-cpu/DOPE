/**
 * DOPE colour tokens — high chroma on true black.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * THREE KINDS OF COLOUR, AND ONLY ONE OF THEM CARRIES MEANING
 * ══════════════════════════════════════════════════════════════════════════
 *   SECTION hue   where you are. Fuchsia, lime, cyan, rose. It colours
 *                 controls, marks, the active tab and a barely-there card
 *                 tint. Labels are neutral. See sections.ts.
 *   STATE hue     what is true. Amber for attention and blocking, steel for
 *                 settling. Global: it is the same on every screen and always
 *                 wins over the section hue.
 *   NEUTRAL ink   everything you read.
 *
 * State colours live here and section colours live in sections.ts so that a
 * component cannot pick up a state colour by asking what section it is in.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * INK AND FILL
 * ══════════════════════════════════════════════════════════════════════════
 * `…Text` is a colour used as ink. `…Fill` is a colour used as a surface, and
 * its label is always `onFill`, which is near-black. White on these fills
 * measures 1.5 to 3.5:1 and must never appear.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * MEASURED
 * ══════════════════════════════════════════════════════════════════════════
 * Ratios below are against #000000, then against the worst surface the token
 * can sit on, which is a pressed card in the Sound section. contrast.test.ts
 * holds every pair.
 */
const palette = {
  /** True black. This is what makes the colour read as emitted light. */
  black: '#000000',
  /** Label ink on any saturated fill. Near-black, never white. */
  nearBlack: '#0A0A0A',

  // ── Home. The most saturated hue in the app, and nothing else gets it ───
  fuchsia: '#D946EF', // 6.07
  fuchsiaHigh: '#F5D0FE', // 15.34 — the hot centre of the arc
  fuchsiaNumeral: '#FAE8FF', // 18.05

  // ── Section hues. Each has less chroma than fuchsia (OKLCH, in brackets) ─
  // fuchsia is 0.259.
  lime: '#A3E635', // 13.93 (0.207)
  cyan: '#22D3EE', // 11.62 (0.134)
  rose: '#FDA4AF', // 11.11 (0.106)

  // ── States ──────────────────────────────────────────────────────────────
  amber: '#FBBF24', // 12.58
  steel: '#94A3B8', // 8.19

  // ── Neutral ink ─────────────────────────────────────────────────────────
  grey50: '#F4F4F5', // 19.11 / 15.41
  grey200: '#D4D4D8', // 14.21 / 11.46
  grey300: '#B4B4BD', // 10.20 / 8.23
  grey400: '#A1A1AA', // 8.19 / 6.61
  grey450: '#93939D', // 6.90 — 10px tab labels, 6.39 on the tab bar
  grey500: '#8A8A94', // 6.14 / 4.96 — the dimmest ink that is allowed to be text
  /** Marks only, never text: 3.93 / 3.17. */
  grey600: '#6A6A74',

  // ── Surfaces and hairlines ──────────────────────────────────────────────
  /** The unlit part of a gauge. Decorative: the number says the same thing. */
  unlit: '#1B191F',
  /** Between two rows. */
  hairline: '#212127',
  outline: '#3A3A41',
  /** The floating tab bar. */
  bar: '#0C0A11',
} as const;

export const colors = {
  background: palette.black,
  /** The floating tab bar's own surface. */
  tabBar: palette.bar,

  border: palette.hairline,
  /** An outline that has to be seen: an unchecked box, a ghost button. */
  borderStrong: palette.grey600,
  /** The shape of something that is not there yet. Decorative. */
  borderFaint: palette.outline,

  // ── Ink ─────────────────────────────────────────────────────────────────
  textPrimary: palette.grey50,
  textValue: palette.grey200,
  textSecondary: palette.grey300,
  textLabel: palette.grey400,
  textMuted: palette.grey500,

  // ── The score ───────────────────────────────────────────────────────────
  /** The lit arc AND the state word under it. Always the same value. */
  scoreArc: palette.fuchsia,
  /** The hot line along the middle of the arc. Its opacity is the light. */
  scoreArcHigh: palette.fuchsiaHigh,
  scoreNumeral: palette.fuchsiaNumeral,
  /** The part of the gauge nothing has reached. */
  gaugeTrack: palette.unlit,

  // ── States. Global, and they override the section hue ───────────────────
  /** Settling: the band, the range and the word. */
  settlingText: palette.steel,
  /** Blocking, and anything else that wants attention. */
  attentionText: palette.amber,
  attentionFill: palette.amber,
  /**
   * Errors and destructive actions. Amber, not a new red: a red would sit
   * between Journal's rose and Home's fuchsia and belong to neither.
   */
  danger: palette.amber,

  // ── Trend ───────────────────────────────────────────────────────────────
  trendUp: palette.fuchsia,
  trendDown: palette.amber,
  trendFlat: palette.grey400,

  // ── Progress. The filled mark is the section's own hue ──────────────────
  progressTrack: palette.grey600,
  progressTrackRecorded: palette.grey400,

  /** The label on ANY saturated fill. */
  onFill: palette.nearBlack,

  tabInactive: palette.grey450,
  transparent: 'transparent',
} as const;

export type ColorToken = keyof typeof colors;
export { palette };
