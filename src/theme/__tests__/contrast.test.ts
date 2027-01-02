/**
 * Every text and background pair in the app, measured.
 *
 * WCAG 2.1 AA: 4.5:1 for text (1.4.3), 3:1 for marks and controls that carry
 * meaning (1.4.11). The palette was measured before it was written down; this is
 * what stops a later retone from undoing that quietly.
 */
import fs from 'fs';
import path from 'path';
import { colors } from '../colors';
import { sections, type SectionName } from '../sections';
import { DIMMEST_BAR } from '../../components/scoreBars';

function channels(hexColor: string): number[] {
  return (hexColor.replace('#', '').match(/../g) ?? []).map(part =>
    parseInt(part, 16),
  );
}

function relativeLuminance(hexColor: string): number {
  const [r, g, b] = channels(hexColor).map(value => {
    const srgb = value / 255;
    return srgb <= 0.03928
      ? srgb / 12.92
      : Math.pow((srgb + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(foreground: string, background: string): number {
  const a = relativeLuminance(foreground);
  const b = relativeLuminance(background);
  const [lighter, darker] = a > b ? [a, b] : [b, a];
  return (lighter + 0.05) / (darker + 0.05);
}

/** `top` at `opacity` over `under`, as one opaque colour. */
function blend(top: string, under: string, opacity: number): string {
  const base = channels(under);
  return `#${channels(top)
    .map((value, i) =>
      Math.round(value * opacity + base[i] * (1 - opacity))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

const TEXT_MIN = 4.5;
const NON_TEXT_MIN = 3;
const SECTION_NAMES = Object.keys(sections) as SectionName[];

/** Every surface text can sit on. A pressed card is the lightest of each. */
const SURFACES: [string, string][] = [
  ['black', colors.background],
  ...SECTION_NAMES.flatMap((name): [string, string][] => [
    [`${name} card`, sections[name].card],
    [`${name} card, pressed`, sections[name].cardPressed],
  ]),
];

/** Journal and Sound lose their tints in the next two parts of this pass. */
const LEFT_TINTED: SectionName[] = ['routine', 'journal', 'sound'];

/** The pairs that fall short, by name, so a failure says which. */
function failures(
  inks: [string, string][],
  surfaces: [string, string][],
  minimum: number,
): string[] {
  return inks.flatMap(([ink, value]) =>
    surfaces
      .map(([surface, background]) => ({
        pair: `${ink} on ${surface}`,
        ratio: contrastRatio(value, background),
      }))
      .filter(({ ratio }) => ratio < minimum)
      .map(({ pair, ratio }) => `${pair}: ${ratio.toFixed(2)}`),
  );
}

/** What sits behind the active tab's label, and behind a chosen trigger's. */
const tints: [string, string][] = [
  ['selected tab', colors.tabSelected],
  ...SECTION_NAMES.map((name): [string, string] => [
    `${name} tint`,
    sections[name].tint,
  ]),
];

describe('text (4.5:1)', () => {
  it('every neutral ink passes on every surface', () => {
    const inks = (
      [
        'textPrimary',
        'textValue',
        'textSecondary',
        'textLabel',
        'textMuted',
      ] as const
    ).map((name): [string, string] => [name, colors[name]]);
    expect(failures(inks, SURFACES, TEXT_MIN)).toEqual([]);
  });

  it('every state colour passes on every surface', () => {
    const inks = (
      [
        'settlingText',
        'attentionText',
        'danger',
        'trendUp',
        'trendDown',
        'trendFlat',
      ] as const
    ).map((name): [string, string] => [name, colors[name]]);
    expect(failures(inks, SURFACES, TEXT_MIN)).toEqual([]);
  });

  it('each section hue passes as ink on its own cards', () => {
    for (const name of SECTION_NAMES) {
      const { ink, card, cardPressed } = sections[name];
      expect(
        failures(
          [[name, ink]],
          [
            ['black', colors.background],
            ['card', card],
            ['pressed card', cardPressed],
          ],
          TEXT_MIN,
        ),
      ).toEqual([]);
    }
  });

  it('the score passes on black, settled and calibrating', () => {
    const inks: [string, string][] = [
      ['scoreNumeral', colors.scoreNumeral],
      ['scoreProvisional', colors.scoreProvisional],
    ];
    expect(failures(inks, [['black', colors.background]], TEXT_MIN)).toEqual(
      [],
    );
  });

  it('the tab labels pass on the tab bar', () => {
    expect(
      failures(
        [['tabInactive', colors.tabInactive]],
        [['tab bar', colors.tabBar]],
        TEXT_MIN,
      ),
    ).toEqual([]);
  });

  it('the active tab’s label and a chosen trigger’s pass on every tint', () => {
    expect(
      failures([['textPrimary', colors.textPrimary]], tints, TEXT_MIN),
    ).toEqual([]);
  });
});

describe('labels on a saturated fill', () => {
  const fills: [string, string][] = [
    ...SECTION_NAMES.map((name): [string, string] => [
      name,
      sections[name].fill,
    ]),
    ['attention', colors.attentionFill],
  ];

  it('are near-black, which passes on every one', () => {
    expect(relativeLuminance(colors.onFill)).toBeLessThan(0.01);
    expect(failures([['onFill', colors.onFill]], fills, TEXT_MIN)).toEqual([]);
  });

  it('could not be white, which passes on none', () => {
    for (const [, fill] of fills) {
      expect(contrastRatio('#FFFFFF', fill)).toBeLessThan(TEXT_MIN);
    }
  });
});

describe('marks (3:1)', () => {
  it('the tab dots show on the bar, and each section’s own on its pill', () => {
    expect(
      contrastRatio(colors.progressTrack, colors.tabBar),
    ).toBeGreaterThanOrEqual(NON_TEXT_MIN);
    for (const name of SECTION_NAMES) {
      const { fill, tint } = sections[name];
      for (const behind of [colors.tabSelected, tint]) {
        expect(contrastRatio(fill, behind)).toBeGreaterThanOrEqual(
          NON_TEXT_MIN,
        );
      }
    }
  });

  it('a bar is visible at its dimmest, on the black it is drawn on', () => {
    for (const bar of [
      colors.chartBar,
      colors.chartBarBest,
      colors.chartBarSettling,
    ]) {
      expect(
        contrastRatio(
          blend(bar, colors.background, DIMMEST_BAR),
          colors.background,
        ),
      ).toBeGreaterThanOrEqual(NON_TEXT_MIN);
    }
  });

  it('every routine mark is visible on every card, the undone ones included', () => {
    const marks: [string, string][] = [
      ['progressTrack', colors.progressTrack],
      ['progressTrackRecorded', colors.progressTrackRecorded],
      ['borderStrong', colors.borderStrong],
    ];
    expect(failures(marks, SURFACES, NON_TEXT_MIN)).toEqual([]);
  });

  it('the lit arc stands clear of the unlit track beneath it', () => {
    // The track is decoration and may be dim. What is lit against it may not.
    for (const lit of [colors.scoreArc, colors.scoreProvisional]) {
      expect(contrastRatio(lit, colors.gaugeTrack)).toBeGreaterThanOrEqual(
        NON_TEXT_MIN,
      );
    }
  });
});

describe('the direction, as numbers', () => {
  it('uses the specified surfaces as given', () => {
    expect(colors.background).toBe('#000000');
    expect(colors.surface).toBe('#1C1C1E');
    expect(colors.gaugeTrack).toBe('#2C2C2E');
    expect(colors.divider).toBe('#2C2C2E');
    expect(colors.track).toBe('#2C2C2E');
  });

  it('never fills a surface with an accent', () => {
    // Every surface outside Routine, which is deliberately left as it was.
    // Journal's tint is the exception inside the rule: a chosen trigger pill.
    const surfaces = SECTION_NAMES.filter(
      name => !LEFT_TINTED.includes(name),
    ).flatMap(name => {
      const { card, cardPressed, control, line } = sections[name];
      return [card, cardPressed, control, line];
    });
    surfaces.push(colors.tabBar, colors.tabSelected, colors.sheet);
    for (const surface of surfaces) {
      const [r, g, b] = channels(surface);
      expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThanOrEqual(2);
    }
  });

  it('uses the specified hues as given', () => {
    expect(colors.scoreArc).toBe('#D946EF');
    expect(colors.scoreArcHigh).toBe('#F5D0FE');
    expect(colors.scoreNumeral).toBe('#FAE8FF');
    expect(sections.routine.ink).toBe('#A3E635');
    expect(sections.sound.ink).toBe('#22D3EE');
    expect(colors.attentionText).toBe('#FBBF24');
    expect(colors.settlingText).toBe('#94A3B8');
  });

  it('gives Home more chroma than any other section', () => {
    const chroma = (hex: string) => {
      const [r, g, b] = channels(hex).map(value => {
        const srgb = value / 255;
        return srgb <= 0.04045
          ? srgb / 12.92
          : Math.pow((srgb + 0.055) / 1.055, 2.4);
      });
      const l = Math.cbrt(
        0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b,
      );
      const m = Math.cbrt(
        0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b,
      );
      const s = Math.cbrt(
        0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b,
      );
      return Math.hypot(
        1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
        0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
      );
    };
    const home = chroma(sections.home.ink);
    for (const name of SECTION_NAMES.filter(other => other !== 'home')) {
      expect(chroma(sections[name].ink)).toBeLessThan(home);
    }
  });

  it('keeps amber out of the section hues, so attention is never decoration', () => {
    for (const name of SECTION_NAMES) {
      expect(sections[name].ink).not.toBe(colors.attentionText);
      expect(sections[name].ink).not.toBe(colors.settlingText);
    }
  });
});

describe('the widget uses the same colours as the app', () => {
  const source = fs.readFileSync(
    path.join(__dirname, '../../../ios/DOPEWidget/DopeWidgetViews.swift'),
    'utf8',
  );

  /** Parses the hand-written Swift token block. */
  function widgetTokens(): Record<string, string> {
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
    expect(Object.keys(widgetTokens()).length).toBeGreaterThanOrEqual(8);
    // And no colour is built anywhere outside the block it parses.
    expect(source.match(/Color\(red:/g)).toHaveLength(
      Object.keys(widgetTokens()).length,
    );
  });

  it('matches the app token of the same name, value for value', () => {
    // Every token in the Swift block, not a list of them kept here: a colour
    // added to the widget has to exist in the app.
    const app = colors as Record<string, string>;
    for (const [name, value] of Object.entries(widgetTokens())) {
      expect({ name, value: app[name]?.toUpperCase() }).toEqual({
        name,
        value,
      });
    }
  });

  it('draws the lit arc clear of its own, darker track', () => {
    // The one value the widget does not share: its track is light ink at a low
    // opacity, and the app's is #2C2C2E.
    const opacity = Number(/trackOpacity = ([\d.]+)/.exec(source)?.[1]);
    const track = blend(colors.scoreNumeral, colors.background, opacity);
    for (const lit of [colors.scoreArc, colors.settlingText]) {
      expect(contrastRatio(lit, track)).toBeGreaterThanOrEqual(NON_TEXT_MIN);
    }
  });

  it('every widget text colour clears 4.5:1 on the widget background', () => {
    // The outline of a block not yet done is a mark, not text.
    const { background, progressTrack, ...tokens } = widgetTokens();
    expect(
      failures(Object.entries(tokens), [['widget', background]], TEXT_MIN),
    ).toEqual([]);
    expect(contrastRatio(progressTrack, background)).toBeGreaterThanOrEqual(
      NON_TEXT_MIN,
    );
  });

  it('draws the arc by the same rules as the app', () => {
    // The geometry is written twice, once per language.
    expect(source).toMatch(/static let start: Double = 135\b/);
    expect(source).toMatch(/static let sweep: Double = 270\b/);
    expect(source).toMatch(/\/ 100, 1\.6\)/);
    expect(source).toMatch(/static let wordClearance: CGFloat = 14\b/);
  });
});
