/**
 * The activity library's reads and writes, for both surfaces.
 *
 * Re-reads on focus, like every other screen here: the Journal and the
 * library are both reachable while the other is mounted, and the local day
 * can roll over underneath either.
 */
import { useCallback, useState } from 'react';
import { useDayFocusEffect } from '../../utils/useDayFocusEffect';
import { useDataLayer } from '../../data/DataProvider';
import type { DataLayer } from '../../data';
import type { ActivityDefinition, ActivityTier } from '../../data/models';
import {
  readRotationState,
  readTodayActivities,
  suggestActivity,
  type ActivityDayView,
  type RotationBlock,
} from '../../activities';
import { addLocalDays } from '../../data/time/localDay';
import { defaultSpanDays } from '../../activities/library';
import { useFocusScoreSync } from '../../scoring/FocusScoreSync';

export type ActivitiesSnapshot = {
  /** Practices running today, with today's record. */
  today: ActivityDayView[];
  /** The one item being offered, or null. */
  suggestion: ActivityDefinition | null;
  /** Why there is no suggestion. 'none' when there is one. */
  blockedBy: RotationBlock;
  /** Library ids the user has adopted at some point. */
  adoptedIds: string[];
  /** Library ids the user turned down. Distinct from adopted: a dismissal is
   *  not an achievement, and labelling it as one misreads the user. */
  dismissedIds: string[];
  /** Ids running right now, so the library can say so. */
  runningIds: string[];
};

const EMPTY: ActivitiesSnapshot = {
  today: [],
  suggestion: null,
  blockedBy: 'none',
  adoptedIds: [],
  dismissedIds: [],
  runningIds: [],
};

export async function readActivities(
  data: DataLayer,
): Promise<ActivitiesSnapshot> {
  const [today, rotation, adoptions] = await Promise.all([
    readTodayActivities(data),
    readRotationState(data),
    data.activities.listAdoptions(),
  ]);

  const { suggestion, blockedBy } = suggestActivity(rotation);

  return {
    today,
    suggestion,
    blockedBy,
    adoptedIds: [...rotation.adoptedIds],
    dismissedIds: [...rotation.dismissedIds],
    runningIds: adoptions
      .filter(adoption => adoption.status === 'active')
      .map(adoption => adoption.activityId),
  };
}

/**
 * Adopts a library item, deriving the span from the library rather than from
 * the caller, so a multi-day practice can never be adopted with the wrong
 * length or no length at all.
 */
export async function adoptActivity(
  data: DataLayer,
  activity: ActivityDefinition,
): Promise<void> {
  const span = defaultSpanDays(activity);
  const startedOn = data.today();

  await data.activities.adopt({
    activityId: activity.id,
    tier: activity.tier,
    startedOn,
    // Inclusive end, so a 3-day practice ends on day 3, not day 4.
    ...(span === null ? {} : { endsOn: addLocalDays(startedOn, span - 1) }),
  });
}

export type ActivitiesState = {
  status: 'loading' | 'ready' | 'error';
  message: string | null;
  snapshot: ActivitiesSnapshot;
  busy: boolean;
};

export type ActivitiesActions = {
  reload: () => Promise<void>;
  adopt: (activity: ActivityDefinition) => Promise<void>;
  dismiss: (activityId: string) => Promise<void>;
  logDay: (adoptionId: string, status: 'kept' | 'missed') => Promise<void>;
  clearDay: (adoptionId: string) => Promise<void>;
  abandon: (adoptionId: string) => Promise<void>;
};

export function useActivities(): [ActivitiesState, ActivitiesActions] {
  const data = useDataLayer();
  // Logging a practice is an input the score will eventually read, so the
  // same refresh path every other input uses applies here too.
  const { refresh: refreshFocusScore } = useFocusScoreSync();
  const [state, setState] = useState<ActivitiesState>({
    status: 'loading',
    message: null,
    snapshot: EMPTY,
    busy: false,
  });

  const load = useCallback(async () => {
    try {
      const snapshot = await readActivities(data);
      setState(current => ({
        ...current,
        status: 'ready',
        message: null,
        snapshot,
      }));
    } catch (cause) {
      setState(current => ({
        ...current,
        status: 'error',
        message: (cause as Error).message,
      }));
    }
  }, [data]);

  useDayFocusEffect(
    useCallback(() => {
      let cancelled = false;
      readActivities(data)
        .then(snapshot => {
          if (!cancelled) {
            setState(current => ({
              ...current,
              status: 'ready',
              message: null,
              snapshot,
            }));
          }
        })
        .catch((cause: unknown) => {
          if (!cancelled) {
            setState(current => ({
              ...current,
              status: 'error',
              message: (cause as Error).message,
            }));
          }
        });
      return () => {
        cancelled = true;
      };
    }, [data]),
  );

  const mutate = useCallback(
    async (write: () => Promise<unknown>) => {
      setState(current => ({ ...current, busy: true, message: null }));
      try {
        await write();
        await load();
        refreshFocusScore();
      } catch (cause) {
        setState(current => ({
          ...current,
          status: 'error',
          message: (cause as Error).message,
        }));
      } finally {
        setState(current => ({ ...current, busy: false }));
      }
    },
    [load, refreshFocusScore],
  );

  const actions: ActivitiesActions = {
    reload: load,

    adopt: activity =>
      mutate(async () => {
        await adoptActivity(data, activity);
        // Adopting answers the suggestion, so the next one varies from it.
        await data.settings.update({ lastSuggestedActivityId: activity.id });
      }),

    dismiss: activityId =>
      mutate(async () => {
        await data.activities.dismiss(activityId);
        await data.settings.update({ lastSuggestedActivityId: activityId });
      }),

    logDay: (adoptionId, status) =>
      mutate(() => data.activities.logDay(adoptionId, status)),

    clearDay: adoptionId =>
      mutate(() => data.activities.clearDay(adoptionId, data.today())),

    abandon: adoptionId =>
      mutate(() => data.activities.setAdoptionStatus(adoptionId, 'abandoned')),
  };

  return [state, actions];
}

export type { ActivityTier };
