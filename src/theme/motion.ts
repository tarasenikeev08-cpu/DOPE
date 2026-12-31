/**
 * DOPE — Motion tokens.
 *
 * Nothing you press waits on any of these: they only ever describe something
 * that has already happened. All of them are skipped under Reduce Motion.
 */
export const motion = {
  /**
   * The settling band closing into a filled arc. Long for an interface, on
   * purpose: it happens once in the life of an account.
   */
  settleMs: 1100,
} as const;
