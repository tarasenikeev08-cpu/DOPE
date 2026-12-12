/**
 * Activity library — public surface.
 *
 * `library.ts` is content and carries the standing safety rule every item is
 * held to. `rotation.ts` decides what to offer next, from rules rather than
 * randomness. Neither touches the database: the repository is in src/data.
 */
export {
  ACTIVITY_LIBRARY,
  ACTIVITY_TIERS,
  TIER_LABELS,
  activitiesByTier,
  defaultSpanDays,
  findActivity,
  isHighEffort,
} from './library';

export {
  EMPTY_ROTATION_STATE,
  MULTI_DAY_UNLOCK_COMPLETIONS,
  allowedTiers,
  suggestActivity,
  type RotationBlock,
  type RotationResult,
  type RotationState,
} from './rotation';

export {
  readRotationState,
  readTodayActivities,
  type ActivityDayView,
} from './activityState';
