/**
 * RangeSelector — the date-range control (7 / 30 / 90 days).
 *
 * A thin binding of the shared SegmentedControl to the range options, so the
 * control's behaviour and accessibility live in one place.
 */
import React from 'react';
import {
  SegmentedControl,
  type SegmentedOption,
} from '../../../components/SegmentedControl';
import { RANGE_OPTIONS, type StatsRangeDays } from '../statisticsViewModel';

export type RangeSelectorProps = {
  value: StatsRangeDays;
  onChange: (days: StatsRangeDays) => void;
};

const OPTIONS: readonly SegmentedOption<StatsRangeDays>[] = RANGE_OPTIONS.map(
  option => ({
    value: option.days,
    label: option.label,
    // "7 days" alone does not say what it applies to when read aloud.
    accessibilityLabel: `Last ${option.label}`,
  }),
);

export function RangeSelector({ value, onChange }: RangeSelectorProps) {
  return (
    <SegmentedControl
      options={OPTIONS}
      value={value}
      onChange={onChange}
      accessibilityLabel="Date range"
    />
  );
}
