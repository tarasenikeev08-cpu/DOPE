/**
 * Section colour — where you are.
 *
 * A section owns one hue and uses it for controls, marks, its tab when active
 * and a tint in its card backgrounds. Labels are neutral grey on every screen,
 * so the hue only ever marks something you can act on or a value being shown.
 * Nothing here means anything: a state (attention, settling) comes from
 * colors.ts and is the same on every screen.
 *
 * Components read these through `useSection()`, so a Card or a Button is one
 * component that takes on the hue of the screen it is on.
 *
 * WHY JOURNAL IS ROSE AND NOT BLUE. Blue #60A5FA measures ΔE 10.8 from the
 * steel of the settling state, where 15 is the floor for telling two colours
 * apart with full colour vision. A blue label would read as "settling". Rose
 * #FDA4AF is 25 from Home's fuchsia and 17 from amber.
 *
 * LIME AND AMBER ARE THE PAIR TO WATCH. Under deuteranopia they are ΔE 1.4
 * apart, so on the Routine screen amber can only ever reinforce a word.
 */
import { palette } from './colors';

export type SectionTokens = {
  /** The hue as ink: a value that belongs to the section. */
  ink: string;
  /** The hue as a surface. Its label is always `colors.onFill`. */
  fill: string;
  /** The hue near white: a slider's thumb, a chart's best day. */
  high: string;
  /** Behind something selected: the active tab, a chosen pill. */
  tint: string;
  /** Card background: the hue at the edge of visibility. */
  card: string;
  /** The same card while pressed. */
  cardPressed: string;
  /** Hairline inside a card. */
  line: string;
};

export type SectionName = 'home' | 'routine' | 'journal' | 'sound' | 'neutral';

export const sections: Record<SectionName, SectionTokens> = {
  home: {
    ink: palette.fuchsia,
    fill: palette.fuchsia,
    high: palette.fuchsiaHigh,
    tint: '#271136',
    card: '#0E0D14',
    cardPressed: '#1A1822',
    line: '#24212D',
  },
  routine: {
    ink: palette.lime,
    fill: palette.lime,
    high: '#ECFCCB',
    tint: '#1D2A0D',
    card: '#0D100B',
    cardPressed: '#171C13',
    line: '#22281C',
  },
  journal: {
    ink: palette.rose,
    fill: palette.rose,
    high: '#FFE4E6',
    tint: '#38191F',
    card: '#130D0F',
    cardPressed: '#211719',
    line: '#2E2125',
  },
  sound: {
    ink: palette.cyan,
    fill: palette.cyan,
    high: '#CFFAFE',
    tint: '#0B2A32',
    card: '#0A1315',
    cardPressed: '#101F22',
    line: '#1A2B2F',
  },
  /** Settings, legal and setup: no section, so no hue. */
  neutral: {
    ink: palette.grey400,
    fill: palette.grey200,
    high: palette.grey50,
    tint: '#26262B',
    card: '#0D0D0F',
    cardPressed: '#1A1A1D',
    line: palette.hairline,
  },
};
