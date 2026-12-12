/**
 * Which practice to put in front of the user next.
 *
 * RULES, NOT RANDOMNESS. Given the same state this returns the same item,
 * every time. That matters for three reasons: a suggestion that changes each
 * time the screen is opened reads as a slot machine, which is the opposite of
 * what this app is; the choice has to be explainable; and a deterministic
 * picker can be tested exhaustively rather than sampled.
 *
 * The rules, in the order they are applied:
 *
 *  1. NEVER re-suggest something dismissed. Turning a suggestion down is a
 *     permanent answer, not a "later".
 *  2. Never re-suggest something already adopted — running, finished or
 *     given up on. Asking someone to adopt what they already abandoned is
 *     the app not paying attention.
 *  3. Never suggest a second HIGH-EFFORT item while one is running. A
 *     two-minute habit alongside a day-long commitment is fine; two
 *     commitments at once is how both get dropped.
 *  4. Never suggest a multi-day practice while any multi-day practice is
 *     running. Stricter than rule 3, and deliberately so: overlapping spans
 *     would also make part 2's analysis unable to attribute an effect.
 *  5. No multi-day commitment out of nowhere. It takes a track record —
 *     MULTI_DAY_UNLOCK_COMPLETIONS finished practices — before the library
 *     will propose one.
 *  6. Vary the tier. A tier other than the last one suggested wins, so the
 *     user is not handed five two-minute habits in a row.
 *
 * Ties break on library order, which is authored as a progression from least
 * to most demanding inside each tier.
 */
import type { ActivityDefinition, ActivityTier } from '../data/models';
import { ACTIVITY_LIBRARY, findActivity, isHighEffort } from './library';

/** Completed practices needed before a multi-day commitment is offered. */
export const MULTI_DAY_UNLOCK_COMPLETIONS = 2;

export type RotationState = {
  /** Library ids the user turned down. */
  dismissedIds: readonly string[];
  /** Library ids ever adopted, whatever became of them. */
  adoptedIds: readonly string[];
  /** Tiers of the adoptions running right now. */
  activeTiers: readonly ActivityTier[];
  /** How many adoptions reached 'completed'. */
  completedCount: number;
  /** The last item put in front of the user, so tiers can alternate. */
  lastSuggestedId: string | null;
};

export const EMPTY_ROTATION_STATE: RotationState = {
  dismissedIds: [],
  adoptedIds: [],
  activeTiers: [],
  completedCount: 0,
  lastSuggestedId: null,
};

/** Why an item is not being offered. Returned so the UI can explain itself. */
export type RotationBlock =
  | 'none'
  | 'all_seen'
  | 'high_effort_running'
  | 'multi_day_running';

export type RotationResult = {
  /** The pick, or null when nothing is eligible. */
  suggestion: ActivityDefinition | null;
  /** Why there is no pick. 'none' when there is one. */
  blockedBy: RotationBlock;
};

/** Which tiers the user's current commitments allow us to offer at all. */
export function allowedTiers(state: RotationState): ActivityTier[] {
  const hasHighEffort = state.activeTiers.some(isHighEffort);
  const hasMultiDay = state.activeTiers.includes('multi_day');
  const earnedMultiDay = state.completedCount >= MULTI_DAY_UNLOCK_COMPLETIONS;

  const tiers: ActivityTier[] = ['two_minute'];
  if (!hasHighEffort) {
    tiers.push('one_day');
    // Rule 4 is stricter than rule 3, so it is checked separately — a
    // multi-day practice is barred by ANY multi-day run, not just a
    // high-effort one.
    if (!hasMultiDay && earnedMultiDay) {
      tiers.push('multi_day');
    }
  }
  return tiers;
}

export function suggestActivity(
  state: RotationState,
  library: readonly ActivityDefinition[] = ACTIVITY_LIBRARY,
): RotationResult {
  const dismissed = new Set(state.dismissedIds);
  const adopted = new Set(state.adoptedIds);

  // Rules 1 and 2 first: these remove an item permanently, so whether the
  // remaining pool is empty for THIS reason is worth telling apart from a
  // pool that is only temporarily closed by a running commitment.
  const unseen = library.filter(
    item => !dismissed.has(item.id) && !adopted.has(item.id),
  );
  if (unseen.length === 0) {
    return { suggestion: null, blockedBy: 'all_seen' };
  }

  const tiers = new Set(allowedTiers(state));
  const eligible = unseen.filter(item => tiers.has(item.tier));

  if (eligible.length === 0) {
    // Nothing offerable right now, but only because of what is running.
    return {
      suggestion: null,
      blockedBy: state.activeTiers.includes('multi_day')
        ? 'multi_day_running'
        : 'high_effort_running',
    };
  }

  // Rule 6: prefer a different tier from last time, but never at the cost of
  // returning nothing — if the only eligible items repeat the tier, repeat it.
  const lastTier = state.lastSuggestedId
    ? findActivity(state.lastSuggestedId)?.tier ?? null
    : null;

  const varied = eligible.filter(item => item.tier !== lastTier);
  const pool = varied.length > 0 ? varied : eligible;

  return { suggestion: pool[0], blockedBy: 'none' };
}
