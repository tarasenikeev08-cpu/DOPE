/**
 * Home — the real reads.
 *
 * Six small queries in parallel, all keyed on the user's LOCAL day via
 * the step-2 helpers. Re-read on every focus, not just mount: Home is a tab
 * that stays mounted while the user journals, ticks off routine blocks and
 * plays soundwaves on other tabs, and the local day can roll over underneath it.
 */
import { useCallback, useState } from 'react';
import { useDayFocusEffect } from '../../utils/useDayFocusEffect';
import { useDataLayer } from '../../data/DataProvider';
import { useFocusScoreSync } from '../../scoring/FocusScoreSync';
import type { DataLayer } from '../../data';
import { addLocalDays, todayLocal } from '../../data/time/localDay';
import { daysBehind } from '../../utils/calibration';
import { deriveHomeViewModel, type HomeViewModel } from './homeViewModel';

/** How far back to look for the last two scores. */
const LOOKBACK_DAYS = 14;
/** The longest range This week can be switched to. */
const TREND_DAYS = 90;

function minuteOfDay(at: Date): number {
  return at.getHours() * 60 + at.getMinutes();
}

export async function loadHomeData(data: DataLayer): Promise<HomeViewModel> {
  const today = data.today();
  const from = addLocalDays(today, -(LOOKBACK_DAYS - 1));

  const [scores, blocks, allBlocks, completions, focusToday, journalToday] =
    await Promise.all([
      data.focusScores.getSeries(addLocalDays(today, -(TREND_DAYS - 1)), today),
      // Weekday mask applied, so a weekday-only block is absent at the weekend.
      data.routine.listBlocksForDate(today),
      data.routine.listBlocks(),
      data.routine.getCompletions(today),
      data.focusSessions.totalInRange(today, today),
      data.journal.getByDate(today),
    ]);

  return deriveHomeViewModel({
    today,
    nowMinute: minuteOfDay(new Date(data.nowMs())),
    scoreSeries: scores.filter(({ localDate }) => localDate >= from),
    scoredDays: scores.filter(record => daysBehind(record) > 0).length,
    blocks,
    hasRoutine: allBlocks.length > 0,
    completions,
    focusTodayMs: focusToday.totalMs,
    journalToday,
  });
}

/** An all-empty model, used for the first frame and if a read fails. */
export function emptyHomeViewModel(): HomeViewModel {
  const today = todayLocal();
  return deriveHomeViewModel({
    today,
    nowMinute: minuteOfDay(new Date()),
    scoreSeries: [],
    scoredDays: 0,
    blocks: [],
    hasRoutine: false,
    completions: [],
    focusTodayMs: 0,
    journalToday: null,
  });
}

export type HomeState = {
  status: 'loading' | 'ready' | 'error';
  message: string | null;
  model: HomeViewModel | null;
};

export function useHomeData(): HomeState {
  const data = useDataLayer();
  // Re-read when the engine stores a new score, not only on focus: Home is
  // usually the focused tab when the launch-time recompute finishes.
  const { version } = useFocusScoreSync();
  const [state, setState] = useState<HomeState>({
    status: 'loading',
    message: null,
    model: null,
  });

  useDayFocusEffect(
    useCallback(() => {
      let cancelled = false;
      // Keep showing the previous numbers while refetching, so returning to
      // the tab does not blank the screen.
      setState(current => ({ ...current, status: 'loading', message: null }));

      loadHomeData(data)
        .then(model => {
          if (!cancelled) {
            setState({ status: 'ready', message: null, model });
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
    }, [data, version]),
  );

  return state;
}
