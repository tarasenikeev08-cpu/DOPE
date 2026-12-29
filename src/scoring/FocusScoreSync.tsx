/**
 * Where the Focus Score engine is actually driven from.
 *
 * Mounted once, inside DataProvider. It owns the five triggers:
 *
 *   LAUNCH       On mount — a catch-up, so a day the app was closed for still
 *                gets scored, and yesterday gets its final value.
 *   FOREGROUND   AppState 'active'. Covers the common case of the app being
 *                left open for days: the launch effect runs once, but coming
 *                back to it should still bring the score up to date. It also
 *                covers a device that slept through the midnight timer.
 *   ROLLOVER     A timer set to the next LOCAL midnight, re-armed each time, so
 *                an app left open across midnight closes off yesterday and
 *                opens today without waiting for the user to do anything. The
 *                delay comes from the step-2 local-day helpers, so DST and
 *                travel are handled in one place rather than assumed to be
 *                86,400,000 ms.
 *   DUE          Every quarter hour. A routine block starts to count when it
 *                ends, which happens on the clock and not on a tap. Block
 *                times move in 15-minute steps, so this lands on each end.
 *   INPUT        A check-in saved, a routine block ticked, a focus session
 *                ended. Today only, which is six small queries.
 *
 * The session-end signal arrives through `watchExternalChanges`, injected by
 * the caller, so this module does not depend on the audio stack — and so a
 * test can drive it without a player.
 */
import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';
import { useDataLayer } from '../data/DataProvider';
import type { DataLayer } from '../data';
import { msUntilNextLocalDay } from '../data/time/localDay';
import {
  createFocusScoreRefresher,
  type FocusScoreRefresher,
} from './focusScoreRefresher';

export { msUntilNextLocalDay };

const QUARTER_HOUR_MS = 15 * 60_000;

/** Every zone's offset is a multiple of 15 minutes, so no zone is needed. */
export function msUntilNextQuarterHour(nowMs: number): number {
  return Math.max(1_000, QUARTER_HOUR_MS - (nowMs % QUARTER_HOUR_MS));
}

export type FocusScoreSyncValue = {
  /** Recompute today. Call after saving an input. */
  refresh: () => void;
  /** Resolves once no recompute is running, so its writes have all landed. */
  whenIdle: () => Promise<void>;
  /** Increments when stored scores changed, so readers can re-query. */
  version: number;
  /** Non-null if the last run failed. */
  error: Error | null;
};

const FocusScoreContext = createContext<FocusScoreSyncValue | null>(null);

export type FocusScoreSyncProviderProps = {
  children: ReactNode;
  /**
   * Subscribe to input changes that happen outside React — in practice a focus
   * session ending, which can happen from the lock screen. Returns an
   * unsubscribe. Injected so this module need not know about audio.
   */
  watchExternalChanges?: (data: DataLayer, onChange: () => void) => () => void;
  /** Test seam: a refresher to use instead of building one. */
  refresher?: FocusScoreRefresher;
};

export function FocusScoreSyncProvider({
  children,
  watchExternalChanges,
  refresher: injected,
}: FocusScoreSyncProviderProps) {
  const data = useDataLayer();
  const refresher = useMemo(
    () => injected ?? createFocusScoreRefresher(data),
    [injected, data],
  );
  const [, setTick] = useState(0);

  // Re-render on every refresher state change, so `version` and `error` below
  // are read fresh rather than copied into state twice.
  useEffect(
    () => refresher.subscribe(() => setTick(tick => tick + 1)),
    [refresher],
  );

  // LAUNCH.
  useEffect(() => {
    refresher.request('launch');
  }, [refresher]);

  // FOREGROUND.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', nextState => {
      if (nextState === 'active') {
        refresher.request('foreground');
      }
    });
    return () => subscription.remove();
  }, [refresher]);

  // ROLLOVER.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;

    const arm = () => {
      timer = setTimeout(() => {
        if (cancelled) {
          return;
        }
        refresher.request('rollover');
        // Re-arm from the new day rather than adding a fixed 24 hours.
        arm();
      }, msUntilNextLocalDay(Date.now(), data.timeZone()));
    };

    arm();
    return () => {
      cancelled = true;
      if (timer) {
        clearTimeout(timer);
      }
    };
  }, [refresher, data]);

  // DUE.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = () => {
      timer = setTimeout(() => {
        refresher.request('input');
        arm();
      }, msUntilNextQuarterHour(Date.now()));
    };
    arm();
    return () => clearTimeout(timer);
  }, [refresher]);

  // INPUT, from outside React.
  useEffect(() => {
    if (!watchExternalChanges) {
      return undefined;
    }
    return watchExternalChanges(data, () => refresher.request('input'));
  }, [watchExternalChanges, data, refresher]);

  const refresherState = refresher.getState();
  const value = useMemo<FocusScoreSyncValue>(
    () => ({
      refresh: () => refresher.request('input'),
      whenIdle: () => refresher.whenIdle(),
      version: refresherState.changeCount,
      error: refresherState.lastError,
    }),
    [refresher, refresherState.changeCount, refresherState.lastError],
  );

  return (
    <FocusScoreContext.Provider value={value}>
      {children}
    </FocusScoreContext.Provider>
  );
}

/**
 * The sync handle. Returns an inert value outside a provider so a screen
 * rendered on its own — in a test, or in isolation — still works.
 */
export function useFocusScoreSync(): FocusScoreSyncValue {
  return (
    useContext(FocusScoreContext) ?? {
      refresh: () => undefined,
      whenIdle: () => Promise.resolve(),
      version: 0,
      error: null,
    }
  );
}
