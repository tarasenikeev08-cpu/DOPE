/**
 * This week — the real queries.
 *
 * Six queries run in parallel. Nothing loads the whole table and filters in JS:
 * every dated figure on the screen comes from a WHERE local_date BETWEEN ? AND ?
 * query, and the sums and tallies are computed by SQLite. That is the reason
 * this app stores its history in SQLite rather than a key-value store.
 */
import { useCallback, useState } from 'react';
import { useDayFocusEffect } from '../../utils/useDayFocusEffect';
import { useDataLayer } from '../../data/DataProvider';
import { useFocusScoreSync } from '../../scoring/FocusScoreSync';
import type { DataLayer } from '../../data';
import {
  deriveStatistics,
  statsPeriod,
  type StatisticsViewModel,
  type StatsRangeDays,
} from './statisticsViewModel';

/** Number of trigger tags shown; keeps the list a bounded height. */
const TRIGGER_LIMIT = 4;

export async function loadStatistics(
  data: DataLayer,
  rangeDays: StatsRangeDays,
): Promise<StatisticsViewModel> {
  // Calendar arithmetic comes from the local-day module, so DST and travel are
  // handled in one place.
  const today = data.today();
  const { from, to, previousFrom, previousTo } = statsPeriod(rangeDays, today);

  const [
    scores,
    previousScores,
    triggerSummary,
    focusTotal,
    blocks,
    completions,
  ] = await Promise.all([
    data.focusScores.getSeries(from, to),
    data.focusScores.getSeries(previousFrom, previousTo),
    data.journal.getTriggerSummary(from, to, { limit: TRIGGER_LIMIT }),
    data.focusSessions.totalInRange(from, to),
    data.routine.listBlocks({ includeDisabled: true }),
    data.routine.getCompletionsRange(from, to),
  ]);

  return deriveStatistics({
    rangeDays,
    today,
    scores,
    previousScores,
    triggerSummary,
    focusTotal,
    blocks,
    completions,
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
