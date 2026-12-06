/**
 * WCAG 2.1 AA contrast guard for the semantic colour tokens.
 *
 * Added after an accessibility pass found 16 failing pairs on Home — the worst
 * being unfilled routine segments at 1.13:1 (invisible) and muted text at
 * 3.82:1 on cards. This test exists so a future retone cannot quietly
 * reintroduce them.
 *
 * Thresholds: 4.5:1 for normal text (1.4.3), 3:1 for non-text UI and
 * meaningful graphics (1.4.11).
 */
import { colors } from '../colors';

function relativeLuminance(hexColor: string): number {
  const channels = (hexColor.replace('#', '').match(/../g) ?? []).map(part => {
    const srgb = parseInt(part, 16) / 255;
    return srgb <= 0.03928
      ? srgb / 12.92
      : Math.pow((srgb + 0.055) / 1.055, 2.4);
  });
  const [r, g, b] = channels;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(foreground: string, background: string): number {
  const a = relativeLuminance(foreground);
  const b = relativeLuminance(background);
  const [lighter, darker] = a > b ? [a, b] : [b, a];
  return (lighter + 0.05) / (darker + 0.05);
}

const TEXT_MIN = 4.5;
const NON_TEXT_MIN = 3;

/** Every background that text is actually rendered on. */
const TEXT_SURFACES: [string, string][] = [
  ['page background', colors.background],
  ['card surface', colors.surface],
  // A pressed card is the lightest background any text sits on — the worst case.
  ['pressed card surface', colors.surfaceElevated],
];

describe('text contrast (WCAG 1.4.3, 4.5:1)', () => {
  const foregrounds: [string, string][] = [
    ['textPrimary', colors.textPrimary],
    ['textSecondary', colors.textSecondary],
    ['textMuted', colors.textMuted],
  ];

  for (const [fgName, fg] of foregrounds) {
    for (const [bgName, bg] of TEXT_SURFACES) {
      it(`${fgName} on ${bgName}`, () => {
        expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(TEXT_MIN);
      });
    }
  }

  it('status and trend text colours pass on a card', () => {
    for (const token of [
      colors.statusActive,
      colors.statusIdle,
      colors.trendUp,
      colors.trendDown,
      colors.trendFlat,
    ]) {
      expect(contrastRatio(token, colors.surface)).toBeGreaterThanOrEqual(
        TEXT_MIN,
      );
    }
  });

  it('inactive tab labels pass against the tab bar', () => {
    expect(
      contrastRatio(colors.tabInactive, colors.surface),
    ).toBeGreaterThanOrEqual(TEXT_MIN);
  });
});

describe('non-text contrast (WCAG 1.4.11, 3:1)', () => {
  it('sparkline bars are visible against the page', () => {
    expect(
      contrastRatio(colors.trendBar, colors.background),
    ).toBeGreaterThanOrEqual(NON_TEXT_MIN);
    expect(
      contrastRatio(colors.trendBarCurrent, colors.background),
    ).toBeGreaterThanOrEqual(NON_TEXT_MIN);
  });

  it('every routine segment state is visible on a card', () => {
    // Includes the unfilled state: "1 of 4" has to be readable from the bar.
    for (const token of [
      colors.progressFill,
      colors.accentBright,
      colors.progressTrack,
      colors.progressTrackRecorded,
    ]) {
      expect(contrastRatio(token, colors.surface)).toBeGreaterThanOrEqual(
        NON_TEXT_MIN,
      );
    }
  });

  it('routine segment states are distinguishable from one another', () => {
    // Not a WCAG rule, but the component is meaningless if two states look
    // the same — which is how skipped/missed and pending previously rendered.
    expect(
      contrastRatio(colors.progressTrack, colors.progressTrackRecorded),
    ).toBeGreaterThan(1.3);
    expect(
      contrastRatio(colors.progressFill, colors.progressTrack),
    ).toBeGreaterThan(1.3);
  });

  it('the active status dot is visible on a card', () => {
    expect(
      contrastRatio(colors.statusActive, colors.surface),
    ).toBeGreaterThanOrEqual(NON_TEXT_MIN);
  });
});
