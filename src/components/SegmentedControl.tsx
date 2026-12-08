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
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, typography } from '../theme';
import { touchHeight, wp } from '../utils/proportions';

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
  return (
    <View
      style={styles.group}
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
    >
      {options.map(option => {
        const selected = option.value === value;
        return (
          <Pressable
            key={String(option.value)}
            onPress={() => onChange(option.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={option.accessibilityLabel ?? option.label}
            style={({ pressed }) => [
              styles.segment,
              selected && styles.segmentSelected,
              pressed && !selected && styles.segmentPressed,
            ]}
          >
            <Text
              style={[styles.label, selected && styles.labelSelected]}
              numberOfLines={1}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    flexDirection: 'row',
    gap: wp(6),
  },
  segment: {
    flex: 1,
    minHeight: touchHeight(44),
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: wp(8),
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  segmentSelected: {
    backgroundColor: colors.surfaceElevated,
    borderColor: colors.accent,
  },
  segmentPressed: {
    backgroundColor: colors.surfaceElevated,
  },
  label: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.label),
    fontWeight: typography.fontWeight.medium,
    ...typography.tabularNums,
  },
  labelSelected: {
    color: colors.textPrimary,
    fontWeight: typography.fontWeight.semibold,
  },
});
