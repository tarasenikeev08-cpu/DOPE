/**
 * `useFocusEffect`, for screens that show TODAY.
 *
 * Tab screens stay mounted, so "on focus" alone is not enough to keep today
 * honest: reopening the app next morning on the tab it was left on fires no
 * focus event, and neither does midnight. Both would leave yesterday on screen
 * under today's controls. So the effect also re-runs, while focused, when the
 * app returns to the foreground and when the local day rolls over.
 *
 * Pass a `useCallback`-wrapped effect, exactly as for `useFocusEffect`.
 */
import { useCallback } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useDataLayer } from '../data/DataProvider';
import { msUntilNextLocalDay } from '../data/time/localDay';

export function useDayFocusEffect(effect: () => void | (() => void)): void {
  const data = useDataLayer();

  useFocusEffect(
    useCallback(() => {
      let cleanUp = effect();
      const rerun = () => {
        cleanUp?.();
        cleanUp = effect();
      };

      let midnight: ReturnType<typeof setTimeout>;
      const armMidnight = () => {
        midnight = setTimeout(() => {
          rerun();
          armMidnight();
        }, msUntilNextLocalDay(data.nowMs(), data.timeZone()));
      };
      armMidnight();

      const subscription = AppState.addEventListener('change', next => {
        if (next === 'active') {
          rerun();
        }
      });

      return () => {
        clearTimeout(midnight);
        subscription.remove();
        cleanUp?.();
      };
    }, [effect, data]),
  );
}
