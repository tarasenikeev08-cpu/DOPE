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
import fs from 'fs';
import path from 'path';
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

// ── Added by the final colour pass ─────────────────────────────────────────

describe('accent fills carry white text (1.4.3)', () => {
  it('white on accentFill clears 4.5:1', () => {
    // Measured 3.96:1 on the old single accent token, which was every
    // primary button in the app. accentFill exists for exactly this.
    expect(
      contrastRatio(colors.textOnAccent, colors.accentFill),
    ).toBeGreaterThanOrEqual(TEXT_MIN);
  });

  it('accent itself still reads as text, which is why it was not darkened', () => {
    // The brand blue is unchanged where it is visible as a mark or a word.
    for (const bg of [colors.background, colors.surface]) {
      expect(contrastRatio(colors.accent, bg)).toBeGreaterThanOrEqual(TEXT_MIN);
    }
  });

  it('accentFill is still visible as a surface', () => {
    expect(
      contrastRatio(colors.accentFill, colors.surface),
    ).toBeGreaterThanOrEqual(NON_TEXT_MIN);
  });
});

describe('functional colours used as text', () => {
  // danger measured 4.27:1 on surfaceSunken, which is why the dictation
  // panel sits on `surface` instead.
  it.each([
    ['danger', colors.danger],
    ['warning', colors.warning],
    ['success', colors.success],
  ])('%s passes on the surfaces it is actually used on', (_name, token) => {
    for (const bg of [colors.background, colors.surface]) {
      expect(contrastRatio(token, bg)).toBeGreaterThanOrEqual(TEXT_MIN);
    }
  });

  it('danger is NOT used as text on the sunken fill, where it fails', () => {
    // Documents the trap rather than the fix: if someone puts danger text on
    // surfaceSunken again, this number is why it must not happen.
    expect(contrastRatio(colors.danger, colors.surfaceSunken)).toBeLessThan(
      TEXT_MIN,
    );
  });
});

describe('the widget uses the same colours as the app', () => {
  /** Parses the hand-written Swift token block. */
  function widgetTokens(): Record<string, string> {
    const source = fs.readFileSync(
      path.join(
        __dirname,
        '..',
        '..',
        '..',
        'ios/DOPEWidget/DopeWidgetViews.swift',
      ),
      'utf8',
    );
    const tokens: Record<string, string> = {};
    const pattern =
      /static let (\w+) = Color\(red: 0x([0-9A-Fa-f]{2}) \/ 255, green: 0x([0-9A-Fa-f]{2}) \/ 255, blue: 0x([0-9A-Fa-f]{2}) \/ 255\)/g;

    for (const match of source.matchAll(pattern)) {
      tokens[match[1]] = `#${match[2]}${match[3]}${match[4]}`.toUpperCase();
    }
    return tokens;
  }

  it('parses the Swift tokens at all', () => {
    // Guards the guard: a rename that breaks the regex must fail loudly
    // rather than silently checking nothing.
    expect(Object.keys(widgetTokens()).length).toBeGreaterThanOrEqual(5);
  });

  it('matches the app token of the same name, value for value', () => {
    // These drifted once: the widget's "textMuted" held neutral500, a MARK
    // colour, and was rendering captions at 3.39:1.
    const widget = widgetTokens();
    const app: Record<string, string> = {
      background: colors.background,
      textPrimary: colors.textPrimary,
      textSecondary: colors.textSecondary,
      textMuted: colors.textMuted,
      accent: colors.accent,
      border: colors.border,
    };

    for (const [name, appValue] of Object.entries(app)) {
      expect({ name, value: widget[name] }).toEqual({
        name,
        value: appValue.toUpperCase(),
      });
    }
  });

  it('every widget text colour clears 4.5:1 on the widget background', () => {
    const widget = widgetTokens();
    for (const name of ['textPrimary', 'textSecondary', 'textMuted']) {
      const ratio = contrastRatio(widget[name], widget.background);
      expect({ name, pass: ratio >= TEXT_MIN }).toEqual({ name, pass: true });
    }
  });
});
