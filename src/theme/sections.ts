/**
 * Section colour — where you are.
 *
 * A section owns one hue and uses it for exactly four things: labels, controls,
 * its tab when active, and a tint in its card backgrounds. Nothing here means
 * anything: a state (attention, settling) comes from colors.ts and is the same
 * on every screen.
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
  /** The hue as ink: section labels, values that belong to the section. */
  ink: string;
  /** The hue as a surface. Its label is always `colors.onFill`. */
  fill: string;
  /** Card background: the hue at the edge of visibility. */
  card: string;
  /** The same card while pressed. The lightest surface text ever sits on. */
  cardPressed: string;
  /** Hairline inside a card, and the outline of an unselected pill. */
  line: string;
};

export type SectionName = 'home' | 'routine' | 'journal' | 'sound' | 'neutral';

export const sections: Record<SectionName, SectionTokens> = {
  home: {
    ink: palette.fuchsia,
    fill: palette.fuchsia,
    card: '#110A13',
    cardPressed: '#1C1120',
    line: '#33203A',
  },
  routine: {
    ink: palette.lime,
    fill: palette.lime,
    card: '#0C100A',
    cardPressed: '#151C11',
    line: '#29341F',
  },
  journal: {
    ink: palette.rose,
    fill: palette.rose,
    card: '#140B0D',
    cardPressed: '#211316',
    line: '#3A2429',
  },
  sound: {
    ink: palette.cyan,
    fill: palette.cyan,
    card: '#081315',
    cardPressed: '#0F1F22',
    line: '#1C363B',
  },
  /** Settings, legal and setup: no section, so no hue. */
  neutral: {
    ink: palette.grey400,
    fill: palette.grey200,
    card: '#0D0D0F',
    cardPressed: '#1A1A1D',
    line: palette.hairline,
  },
};
