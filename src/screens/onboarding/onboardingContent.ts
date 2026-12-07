/**
 * Onboarding copy and option data, kept out of the screens.
 *
 * Tone: plain and level. It names what is happening without flattering the
 * user or moralising at them — someone installing this already knows why.
 */
import type { RoutineBlockInput } from '../../data/models';
import { EVERY_DAY } from '../../data/models';

export const ONBOARDING_STEP_COUNT = 5;

/**
 * What is pulling the user's attention. Descriptive, not pejorative: these are
 * things people use, and the point is to notice them, not to be told off.
 */
export const DISTRACTION_OPTIONS = [
  { id: 'social', label: 'Social feeds' },
  { id: 'short_video', label: 'Short video' },
  { id: 'news', label: 'News cycles' },
  { id: 'messaging', label: 'Messaging' },
  { id: 'games', label: 'Games' },
  { id: 'shopping', label: 'Shopping' },
] as const;

export type DistractionId = (typeof DISTRACTION_OPTIONS)[number]['id'];

/**
 * A deliberately small first routine: three blocks that cover a morning, a
 * working stretch and an evening. Pre-selected, because a new user accepting a
 * sensible default is better than a new user designing a schedule.
 *
 * This is NOT the same data as the routine editor's type presets: those exist
 * to help build any block, this is one curated starting day.
 */
export type StarterBlock = {
  id: string;
  input: Omit<RoutineBlockInput, 'sortOrder'>;
  summary: string;
};

export const STARTER_BLOCKS: readonly StarterBlock[] = [
  {
    id: 'starter_morning',
    summary: 'Phone stays down for the first hour',
    input: {
      label: 'No-phone morning',
      kind: 'no_phone',
      startMinute: 7 * 60,
      endMinute: 8 * 60,
      daysOfWeek: EVERY_DAY,
    },
  },
  {
    id: 'starter_focus',
    summary: 'One protected stretch of work',
    input: {
      label: 'Focus block',
      kind: 'focus',
      startMinute: 10 * 60,
      endMinute: 12 * 60,
      daysOfWeek: EVERY_DAY,
    },
  },
  {
    id: 'starter_wind_down',
    summary: 'Screens off before bed',
    input: {
      label: 'Wind-down',
      kind: 'wind_down',
      startMinute: 21 * 60 + 30,
      endMinute: 22 * 60 + 30,
      daysOfWeek: EVERY_DAY,
    },
  },
];

/**
 * Paywall placeholder.
 *
 * Deliberately no prices. Pricing is an open decision, and putting invented
 * numbers on a paywall — even a stub — is exactly the kind of figure someone
 * screenshots and then holds you to.
 */
export const PLAN_PLACEHOLDERS = [
  {
    id: 'monthly',
    label: 'Monthly',
    note: 'Billed each month',
  },
  {
    id: 'lifetime',
    label: 'Lifetime',
    note: 'One payment, considered for launch',
  },
] as const;
