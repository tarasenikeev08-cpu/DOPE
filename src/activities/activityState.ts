/**
 * The bridge between the stored data and the two pure modules.
 *
 * Reads the repository, assembles the `RotationState` the picker needs, and
 * builds the view the Journal renders. Keeping it here means `rotation.ts`
 * stays a pure function of its input and `library.ts` stays content.
 */
import type { DataLayer } from '../data';
import type {
  ActivityAdoption,
  ActivityDayLog,
  ActivityDayStatus,
  ActivityDefinition,
} from '../data/models';
import { findActivity } from './library';
import type { RotationState } from './rotation';

/** One running practice, as the Journal shows it for today. */
export type ActivityDayView = {
  adoption: ActivityAdoption;
  /** Null when a stored adoption references an id this build no longer has. */
  definition: ActivityDefinition | null;
  /** Today's record. Null means NOT RECORDED, which is not 'missed'. */
  status: ActivityDayStatus | null;
  /** Day number within a multi-day span, 1-based. Null for single-day tiers. */
  dayNumber: number | null;
  /** Total days in a multi-day span. Null for single-day tiers. */
  totalDays: number | null;
  /** Days marked kept so far, for multi-day progress. */
  keptDays: number;
};

/** Inclusive day count between two local dates. */
function spanDays(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  return Math.round((end - start) / 86_400_000) + 1;
}

export async function readRotationState(
  data: DataLayer,
): Promise<RotationState> {
  const [adoptions, dismissedIds, settings] = await Promise.all([
    data.activities.listAdoptions(),
    data.activities.listDismissedIds(),
    data.settings.getAll(),
  ]);

  return {
    dismissedIds,
    adoptedIds: adoptions.map(adoption => adoption.activityId),
    activeTiers: adoptions
      .filter(adoption => adoption.status === 'active')
      .map(adoption => adoption.tier),
    completedCount: adoptions.filter(
      adoption => adoption.status === 'completed',
    ).length,
    lastSuggestedId: settings.lastSuggestedActivityId,
  };
}

/**
 * Today's running practices, with their logs.
 *
 * Closes out any span that has already finished first, so a practice whose
 * last day has passed is reported as completed rather than lingering as
 * something the user still has to tick off.
 */
export async function readTodayActivities(
  data: DataLayer,
): Promise<ActivityDayView[]> {
  const today = data.today();
  await data.activities.closeFinishedAdoptions(today);

  const [adoptions, logs] = await Promise.all([
    data.activities.listActiveOn(today),
    data.activities.getLogsForDate(today),
  ]);

  const byAdoption = new Map<string, ActivityDayLog>(
    logs.map(log => [log.adoptionId, log]),
  );

  const keptCounts = await Promise.all(
    adoptions.map(adoption =>
      adoption.tier === 'multi_day'
        ? data.activities.countKeptDays(adoption.id)
        : Promise.resolve(0),
    ),
  );

  return adoptions.map((adoption, index) => ({
    adoption,
    definition: findActivity(adoption.activityId),
    status: byAdoption.get(adoption.id)?.status ?? null,
    dayNumber:
      adoption.endsOn === null ? null : spanDays(adoption.startedOn, today),
    totalDays:
      adoption.endsOn === null
        ? null
        : spanDays(adoption.startedOn, adoption.endsOn),
    keptDays: keptCounts[index],
  }));
}
