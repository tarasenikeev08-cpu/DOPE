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
      colors.accentText,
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

  it('danger ink clears the text floor on every surface', () => {
    // This used to be the trap: danger ink on a lifted sunken panel measured
    // 4.27:1. The revised direction has no lifted panels at all — every
    // surface token resolves to the flat base — so the pair now passes, and
    // the guard is that it KEEPS passing wherever it is used.
    expect(contrastRatio(colors.danger, colors.surfaceSunken)).toBeGreaterThanOrEqual(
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
      settlingText: colors.settlingText,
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

/**
 * The revised direction, measured. Every number here was computed before the
 * palette was written down, not after — four of the spec's values failed and
 * were lifted by the minimum needed.
 */
describe('the revised palette', () => {
  const BASE = colors.background;

  it('base is the warm charcoal the spec names, not pure black', () => {
    expect(BASE.toUpperCase()).toBe('#141211');
  });

  it('every ink in the ramp clears the text floor on the base', () => {
    const ramp: [string, string][] = [
      ['textPrimary', colors.textPrimary],
      ['textValue', colors.textValue],
      ['textBody', colors.textBody],
      ['textLabel', colors.textLabel],
      ['textMuted', colors.textMuted],
      ['tabInactive', colors.tabInactive],
    ];
    for (const [name, value] of ramp) {
      const ratio = contrastRatio(value, BASE);
      expect({ name, pass: ratio >= TEXT_MIN }).toEqual({ name, pass: true });
    }
  });

  it('holds the four values that were lifted off the spec', () => {
    // If someone "corrects" these back to the spec sheet, this fails and says
    // what the spec value measured.
    expect(colors.textMuted.toUpperCase()).toBe('#847B74'); // was #6F6862, 3.41
    expect(colors.tabInactive.toUpperCase()).toBe('#847C72'); // was #5F5952, 2.70
    expect(colors.progressTrack.toUpperCase()).toBe('#676058'); // was #3A3632, 1.56
    expect(colors.settlingDashText.toUpperCase()).toBe('#5A6266'); // was #565E62, 2.82
  });

  it('reads both state inks as text, and as small text', () => {
    // The state word is 11px, so these have to clear 4.5 and not just 3.
    expect(contrastRatio(colors.accentText, BASE)).toBeGreaterThanOrEqual(
      TEXT_MIN,
    );
    expect(contrastRatio(colors.settlingText, BASE)).toBeGreaterThanOrEqual(
      TEXT_MIN,
    );
    expect(contrastRatio(colors.blockingText, BASE)).toBeGreaterThanOrEqual(
      TEXT_MIN,
    );
  });

  it('keeps the range dash perceivable as a graphic', () => {
    // A joining glyph, not a numeral: 3:1 is the floor it has to clear.
    expect(
      contrastRatio(colors.settlingDashText, BASE),
    ).toBeGreaterThanOrEqual(NON_TEXT_MIN);
  });

  describe('the ochre split', () => {
    it('never puts white on an ochre fill', () => {
      // 2.30:1. This is the pairing the accent/accentFill split exists to
      // prevent, and the reason the fill ships with its label colour beside it.
      expect(contrastRatio('#FFFFFF', colors.accentFill)).toBeLessThan(
        NON_TEXT_MIN,
      );
      expect(colors.onAccentFill).not.toBe('#FFFFFF');
    });

    it('labels an ochre fill with the base, which passes', () => {
      expect(colors.onAccentFill.toUpperCase()).toBe('#141211');
      expect(
        contrastRatio(colors.onAccentFill, colors.accentFill),
      ).toBeGreaterThanOrEqual(TEXT_MIN);
    });

    it('does the same for the terracotta fill', () => {
      expect(contrastRatio('#FFFFFF', colors.blockingFill)).toBeLessThan(
        TEXT_MIN,
      );
      expect(
        contrastRatio(colors.onBlockingFill, colors.blockingFill),
      ).toBeGreaterThanOrEqual(TEXT_MIN);
    });
  });

  it('records that ochre and terracotta do NOT separate without colour', () => {
    // MEASURED, AND IT IS A LIMITATION, NOT A PASS.
    //
    // The spec says terracotta is "a separate hue family from ochre so
    // good-state and attention-state can't be confused". Against each other
    // they measure 1.45:1, and in greyscale they are 169 and 139 out of 255 —
    // two warm browns differing mainly in the green channel, which is exactly
    // the channel a red-green deficiency compresses. Anyone who cannot
    // separate the hues cannot separate these two states by colour.
    //
    // It is not a defect in the shipped UI: the two never appear as two states
    // of one control. Ochre is the score numeral, HOLDING, and filled routine
    // marks; terracotta is the blocking row. Every place either carries
    // meaning, a WORD carries the same meaning beside it.
    //
    // This test exists so that stops being an accident. If a future control
    // uses these as its only two states, the fix is a second channel — shape,
    // position or a word — not a recolour, because lifting either hue far
    // enough to separate them would break the palette the spec is built on.
    expect(contrastRatio(colors.accentText, colors.blockingText)).toBeLessThan(
      NON_TEXT_MIN,
    );
  });
});
