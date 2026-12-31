/**
 * DOPE — Border radius tokens.
 *
 * Cards are 20, anything you type into is 16, and anything you can select or
 * press is a pill.
 */
export const radius = {
  none: 0,
  /** Marks inside a chart. */
  xs: 4,
  /** Checkboxes and the bars of a weekly chart. */
  sm: 8,
  /** Text fields and wells. */
  md: 16,
  /** Cards and sheets. */
  lg: 20,
  /** Chips, buttons, the tab bar. */
  pill: 999,
} as const;

export type RadiusToken = keyof typeof radius;
