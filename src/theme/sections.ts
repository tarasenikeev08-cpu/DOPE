/**
 * Section colour — where you are.
 *
 * A section owns one hue, and components read it through `useSection()`, so a
 * Button is one component that takes on the hue of the screen it is on. Where
 * that hue may appear is a short list; see AN ACCENT NEVER FILLS A SURFACE in
 * colors.ts. Cards, dividers and controls are the same neutrals everywhere.
 *
 * ROUTINE IS THE EXCEPTION. It is deliberately left as it was, tinted cards and
 * all, so its surfaces are written out here instead of coming from NEUTRAL.
 *
 * WHY JOURNAL IS ROSE AND NOT BLUE. Blue #60A5FA measures ΔE 10.8 from the
 * steel the widget uses for settling, where 15 is the floor for telling two
 * colours apart with full colour vision. Rose #FDA4AF is 25 from Home's fuchsia
 * and 17 from amber.
 *
 * LIME AND AMBER ARE THE PAIR TO WATCH. Under deuteranopia they are ΔE 1.4
 * apart, so on the Routine screen amber can only ever reinforce a word.
 */
import { palette } from './colors';

export type SectionTokens = {
  /** The hue as ink: a value that belongs to the section. */
  ink: string;
  /** The hue as a fill. Its label is always `colors.onFill`. */
  fill: string;
  /** The hue near white. */
  high: string;
  /** Behind a chosen pill. */
  tint: string;
  /** Behind a pill that is not chosen. */
  control: string;
  card: string;
  /** The same card while pressed. */
  cardPressed: string;
  /** Hairline inside a card. */
  line: string;
};

export type SectionName = 'home' | 'routine' | 'journal' | 'sound' | 'neutral';

const NEUTRAL = {
  tint: palette.surfaceRaised,
  control: palette.surfaceRaised,
  card: palette.surface,
  cardPressed: palette.surfacePressed,
  line: palette.surfaceRaised,
} as const;

export const sections: Record<SectionName, SectionTokens> = {
  home: {
    ink: palette.fuchsia,
    fill: palette.fuchsia,
    high: palette.fuchsiaHigh,
    ...NEUTRAL,
  },
  routine: {
    ink: palette.lime,
    fill: palette.lime,
    high: '#ECFCCB',
    tint: '#1D2A0D',
    control: '#0D100B',
    card: '#0D100B',
    cardPressed: '#171C13',
    line: '#22281C',
  },
  journal: {
    ink: palette.rose,
    fill: palette.rose,
    high: '#FFE4E6',
    ...NEUTRAL,
    // A chosen trigger. The one place a hue sits behind anything, under an
    // outline of the same hue.
    tint: '#38191F',
  },
  sound: {
    ink: palette.cyan,
    fill: palette.cyan,
    high: '#CFFAFE',
    tint: '#0B2A32',
    control: '#0A1315',
    card: '#0A1315',
    cardPressed: '#101F22',
    line: '#1A2B2F',
  },
  /** Settings, legal and setup: no section, so no hue. */
  neutral: {
    ink: palette.grey400,
    fill: palette.grey200,
    high: palette.grey50,
    ...NEUTRAL,
    // Setup screens put their pills straight on black.
    control: palette.surface,
  },
};
