/**
 * The real numbers Settings shows.
 *
 * Only things that genuinely exist: how many routine blocks are configured, how
 * many blocking categories were chosen during onboarding, and how many records
 * are actually held on the device.
 */
import { useCallback, useState } from 'react';
import { useDayFocusEffect } from '../../utils/useDayFocusEffect';
import { useDataLayer } from '../../data/DataProvider';
import type { DataLayer } from '../../data';

export type SettingsOverview = {
  routineBlockCount: number;
  blockerIntentCount: number;
  /** Total rows the user owns, across every data table. */
  recordCount: number;
};

const EMPTY: SettingsOverview = {
  routineBlockCount: 0,
  blockerIntentCount: 0,
  recordCount: 0,
};

export async function readSettingsOverview(
  data: DataLayer,
): Promise<SettingsOverview> {
  const [blocks, settings, recordCount] = await Promise.all([
    data.routine.listBlocks(),
    data.settings.getAll(),
    data.countAllRecords(),
  ]);

  return {
    routineBlockCount: blocks.length,
    blockerIntentCount: settings.blockerIntent.length,
    recordCount,
  };
}

export function useSettingsOverview(): SettingsOverview {
  const data = useDataLayer();
  const [overview, setOverview] = useState<SettingsOverview>(EMPTY);

  useDayFocusEffect(
    useCallback(() => {
      let cancelled = false;
      readSettingsOverview(data)
        .then(next => {
          if (!cancelled) {
            setOverview(next);
          }
        })
        .catch(() => undefined);
      return () => {
        cancelled = true;
      };
    }, [data]),
  );

  return overview;
}
