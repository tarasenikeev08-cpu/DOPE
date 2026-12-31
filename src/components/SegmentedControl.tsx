/**
 * SegmentedControl — pick one of a small set of options, always visible.
 *
 * Extracted when a second screen needed the same pattern (Statistics' date
 * range, Routine's Today/Routine switch): same purpose, same behaviour, so one
 * pattern rather than two look-alikes.
 *
 * Each segment clears the 44pt touch minimum, and exposes radio semantics so
 * assistive technology announces the selection rather than just the label.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { spacing } from '../theme';
import { useIsLargeType } from '../utils/largeType';
import { wp } from '../utils/proportions';
import { Pill } from './Pill';

export type SegmentedOption<T extends string | number> = {
  value: T;
  label: string;
  /** Defaults to `label`; set when the label alone is ambiguous out of context. */
  accessibilityLabel?: string;
};

export type SegmentedControlProps<T extends string | number> = {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel: string;
};

export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: SegmentedControlProps<T>) {
  const stacked = useIsLargeType();
  return (
    <View
      style={[styles.group, stacked && styles.stacked]}
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
    >
      {options.map(option => (
        <Pill
          key={String(option.value)}
          label={option.label}
          accessibilityLabel={option.accessibilityLabel}
          selected={option.value === value}
          onPress={() => onChange(option.value)}
          role="radio"
          grow={!stacked}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    flexDirection: 'row',
    gap: wp(spacing.sm),
  },
  /** Side by side, a label at an accessibility size is cut to a letter. */
  stacked: {
    flexDirection: 'column',
  },
});
