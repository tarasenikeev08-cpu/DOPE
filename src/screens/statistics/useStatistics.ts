/**
 * Statistics — the real queries.
 *
 * Six date-bounded SQL queries run in parallel. Nothing loads the whole table
 * and filters in JS: every figure on the screen is produced by a WHERE
 * local_date BETWEEN ? AND ? query, and the aggregates (AVG, SUM, COUNT,
 * json_each GROUP BY) are computed by SQLite. That is the reason this app
 * stores its history in SQLite rather than a key-value store.
 */
import { useCallback, useState } from 'react';
import { useDayFocusEffect } from '../../utils/useDayFocusEffect';
import { useDataLayer } from '../../data/DataProvider';
import { useFocusScoreSync } from '../../scoring/FocusScoreSync';
import type { DataLayer } from '../../data';
import { addLocalDays, todayLocal } from '../../data/time/localDay';
import {
  deriveStatistics,
  type StatisticsViewModel,
  type StatsRangeDays,
} from './statisticsViewModel';

/** Number of trigger tags shown; keeps the card a bounded height. */
const TRIGGER_LIMIT = 4;

export async function loadStatistics(
  data: DataLayer,
  rangeDays: StatsRangeDays,
): Promise<StatisticsViewModel> {
  // Range ends today in the user's LOCAL day and spans `rangeDays` inclusive.
  // Calendar arithmetic comes from the step-2 local-day module, so DST and
  // travel are handled in one place.
  const to = todayLocal();
  const from = addLocalDays(to, -(rangeDays - 1));
  // The equal-length window immediately before, for the attempts comparison.
  const previousTo = addLocalDays(from, -1);
  const previousFrom = addLocalDays(previousTo, -(rangeDays - 1));

  const [
    scores,
    averageScore,
    triggerSummary,
    focusTotal,
    attemptsTotal,
    previousAttemptsTotal,
  ] = await Promise.all([
    data.focusScores.getSeries(from, to),
    data.focusScores.averageInRange(from, to),
    data.journal.getTriggerSummary(from, to, { limit: TRIGGER_LIMIT }),
    data.focusSessions.totalInRange(from, to),
    data.blockAttempts.totalInRange(from, to),
    data.blockAttempts.totalInRange(previousFrom, previousTo),
  ]);

  return deriveStatistics({
    rangeDays,
    from,
    to,
    scores,
    averageScore,
    triggerSummary,
    focusTotal,
    attemptsTotal,
    previousAttemptsTotal,
    // Deliberately conservative: a previous window with no recorded opens is
    // indistinguishable from a window where the app was not in use, so no
    // delta is claimed. This under-reports improvement rather than inventing
    // a baseline the data does not support.
    hasPreviousPeriodData: previousAttemptsTotal > 0,
  });
}

export type StatisticsState =
  | { status: 'loading'; model: StatisticsViewModel | null }
  | { status: 'ready'; model: StatisticsViewModel }
  | { status: 'error'; message: string; model: StatisticsViewModel | null };

export function useStatistics(rangeDays: StatsRangeDays): StatisticsState {
  const data = useDataLayer();
  /** Re-read when the engine stores a score, so the trend fills in live. */
  const { version } = useFocusScoreSync();
  const [state, setState] = useState<StatisticsState>({
    status: 'loading',
    model: null,
  });

  useDayFocusEffect(
    useCallback(() => {
      let cancelled = false;
      // Keep showing the previous numbers while refetching, so switching range
      // does not blank the screen.
      setState(current => ({ status: 'loading', model: current.model }));

      loadStatistics(data, rangeDays)
        .then(model => {
          if (!cancelled) {
            setState({ status: 'ready', model });
          }
        })
        .catch((cause: unknown) => {
          if (!cancelled) {
            setState(current => ({
              status: 'error',
              message: (cause as Error).message,
              model: current.model,
            }));
          }
        });

      return () => {
        cancelled = true;
      };
      // `version` is a re-run signal, not a value this callback reads: it
      // changes when the scoring engine stores a score, which is when these
      // queries need running again. exhaustive-deps cannot express that.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [data, rangeDays, version]),
  );

  return state;
}
