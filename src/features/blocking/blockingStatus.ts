/**
 * The ONE place the app says what blocking is doing.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * WHY THREE STATES AND NOT TWO
 * ══════════════════════════════════════════════════════════════════════════
 * The design spec asked for "Awaiting approval". That is not true today and
 * saying it would be a lie in the user's favour: it implies an application has
 * been submitted to Apple and is sitting in a queue. Nothing has been
 * submitted. The Family Controls entitlement has not been applied for, and the
 * native Screen Time module does not exist.
 *
 * "Not set up" — what the app said before — is the same lie in a quieter voice.
 * It puts the gap on the user, as though a switch were waiting for them to
 * flip it, when in fact there is no switch.
 *
 *   notBuilt          The honest state TODAY. Nothing to set up, nothing
 *                     pending. It is not built.
 *   awaitingApproval  Becomes true once the entitlement has ACTUALLY been
 *                     applied for and Apple has not yet answered.
 *   ready             The entitlement is granted and the module exists;
 *                     `isEnforcing` then says whether it is running now.
 *
 * Switching states later is a one-line change to BLOCKING_PHASE, and every
 * surface — Home, Settings, the widget snapshot — follows from here. Nothing
 * reads the phase from a routine window: a routine block records what someone
 * intends to do, never evidence that an app was withheld.
 */
export type BlockingPhase = 'notBuilt' | 'awaitingApproval' | 'ready';

/**
 * The current phase. `notBuilt` until the Family Controls entitlement is
 * applied for, at which point this becomes `awaitingApproval`, and `ready`
 * when it is granted and the native module ships.
 */
export const BLOCKING_PHASE: BlockingPhase = 'notBuilt';

export type BlockingCopy = {
  /** The small label beside the status dot. */
  eyebrow: string;
  /** The headline. This line IS the status; it is never clamped. */
  headline: string;
  /** One short clause on where things stand. */
  detail: string;
  /** The same thing in a single sentence, for Settings rows and the widget. */
  short: string;
};

export function blockingCopy(
  phase: BlockingPhase = BLOCKING_PHASE,
  isEnforcing = false,
): BlockingCopy {
  switch (phase) {
    case 'ready':
      return isEnforcing
        ? {
            eyebrow: 'Blocking active',
            headline: 'Blocking active',
            detail: 'Running now',
            short: 'Active',
          }
        : {
            eyebrow: 'Blocking off',
            headline: 'Blocking off',
            detail: 'Set up, not running right now',
            short: 'Off',
          };
    case 'awaitingApproval':
      return {
        eyebrow: 'Blocking awaiting approval',
        headline: 'Awaiting approval',
        detail: 'Apple has not answered the permission request yet',
        short: 'Awaiting approval',
      };
    case 'notBuilt':
    default:
      return {
        eyebrow: 'Blocking not built',
        headline: 'Not built yet',
        detail: 'Arriving in a later version',
        short: 'Not built yet',
      };
  }
}

/** True only in `ready`. Nothing else can honestly claim to be enforcing. */
export function canEnforce(phase: BlockingPhase = BLOCKING_PHASE): boolean {
  return phase === 'ready';
}
