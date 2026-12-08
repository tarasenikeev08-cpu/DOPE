/**
 * Focus Score engine — public surface.
 *
 * `focusScore.ts` holds the formula and is a pure function of its inputs;
 * `collectInputs.ts` is the only part that touches the database. Read the doc
 * block at the top of focusScore.ts for the formula, the weights and the
 * reasoning behind each one.
 */
export {
  BASELINE_SCORE,
  BREADTH_FULL_WEIGHT,
  BLOCKED_ATTEMPTS_AVAILABLE,
  BLOCKED_ATTEMPTS_FOR_ZERO,
  FOCUS_MINUTES_FOR_FULL_CREDIT,
  FOCUS_SCORE_VERSION,
  WARM_UP_DAYS,
  WARM_UP_WINDOW_DAYS,
  WEIGHTS,
  isScoredDay,
  scoreDay,
  type ComponentState,
  type FocusScoreComponentId,
  type FocusScoreContribution,
  type FocusScoreInputs,
  type FocusScoreResult,
} from './focusScore';

export {
  collectFocusScoreInputs,
  loadActivityWindow,
  type ActivityWindow,
} from './collectInputs';

export {
  recomputeFocusScore,
  recomputeFocusScores,
  recomputeRecentFocusScores,
  toBreakdown,
  type RecomputeOutcome,
} from './recompute';
